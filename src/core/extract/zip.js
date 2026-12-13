/**
 * 라이브러리 없이 zip 파일을 읽는다. (.pptx는 zip 안에 XML 파일들이 든 구조다)
 * - 파일 끝의 "중앙 목록(central directory)"으로 안의 파일 이름·위치·크기를 찾는다.
 * - 압축 방식은 그대로 저장(0)과 deflate(8)만 지원한다. Office 파일은 이 두 가지를 쓴다.
 * - deflate는 브라우저 내장 DecompressionStream('deflate-raw')로 푼다. (외부 라이브러리 불필요)
 * - 4GB가 넘는 zip(ZIP64)과 zip 자체 암호는 지원하지 않는다.
 * DOM을 쓰지 않는다.
 */

const SIGNATURES = Object.freeze({
  LOCAL_FILE: 0x04034b50,
  CENTRAL_FILE: 0x02014b50,
  END_OF_CENTRAL_DIRECTORY: 0x06054b50,
});
const END_RECORD_SIZE = 22;
/** 끝 기록 뒤에 붙을 수 있는 주석의 최대 길이 */
const MAX_COMMENT_SIZE = 0xffff;
const LOCAL_HEADER_SIZE = 30;
const CENTRAL_HEADER_SIZE = 46;
const ZIP64_MARKER = 0xffffffff;
const FLAG_ENCRYPTED = 0x1;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;

export const ZIP_ERRORS = Object.freeze({
  NOT_ZIP: 'not-zip',
  UNSUPPORTED: 'unsupported-zip',
  ENCRYPTED: 'encrypted',
  CORRUPT: 'corrupt',
  TOO_LARGE: 'too-large',
});

export class ZipError extends Error {
  /**
   * @param {string} code ZIP_ERRORS 중 하나
   * @param {string} [detail] 개발용 설명
   */
  constructor(code, detail = '') {
    super(detail || code);
    this.name = 'ZipError';
    this.code = code;
  }
}

/**
 * @typedef {Object} ZipEntry
 * @property {string} name
 * @property {number} method
 * @property {number} flags
 * @property {number} compressedSize
 * @property {number} uncompressedSize
 * @property {number} localHeaderOffset
 */

/**
 * @param {Uint8Array} bytes
 * @returns {boolean} zip 파일의 첫 4바이트(PK\x03\x04)로 시작하는지
 */
export function looksLikeZip(bytes) {
  return bytes.length >= 4 && new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true) === SIGNATURES.LOCAL_FILE;
}

/**
 * @param {DataView} view
 * @returns {number} 끝 기록의 위치
 */
function findEndRecord(view) {
  const lowest = Math.max(0, view.byteLength - END_RECORD_SIZE - MAX_COMMENT_SIZE);
  for (let offset = view.byteLength - END_RECORD_SIZE; offset >= lowest; offset -= 1) {
    if (view.getUint32(offset, true) === SIGNATURES.END_OF_CENTRAL_DIRECTORY) return offset;
  }
  throw new ZipError(ZIP_ERRORS.NOT_ZIP, 'zip 끝 기록 없음');
}

/**
 * zip 안의 파일 목록을 읽는다.
 * @param {Uint8Array} bytes
 * @returns {Map<string, ZipEntry>}
 */
export function readZipDirectory(bytes) {
  if (bytes.length < END_RECORD_SIZE) throw new ZipError(ZIP_ERRORS.NOT_ZIP, '너무 짧음');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = findEndRecord(view);
  const entryCount = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  const directoryOffset = view.getUint32(end + 16, true);
  if (entryCount === 0xffff || directorySize === ZIP64_MARKER || directoryOffset === ZIP64_MARKER) {
    throw new ZipError(ZIP_ERRORS.UNSUPPORTED, 'ZIP64');
  }
  if (directoryOffset + directorySize > end) throw new ZipError(ZIP_ERRORS.CORRUPT, '중앙 목록 위치가 맞지 않음');

  const decoder = new TextDecoder('utf-8');
  const entries = new Map();
  let offset = directoryOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + CENTRAL_HEADER_SIZE > end || view.getUint32(offset, true) !== SIGNATURES.CENTRAL_FILE) {
      throw new ZipError(ZIP_ERRORS.CORRUPT, `중앙 목록 ${index}번 손상`);
    }
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const entry = {
      name: decoder.decode(bytes.subarray(offset + CENTRAL_HEADER_SIZE, offset + CENTRAL_HEADER_SIZE + nameLength)),
      flags: view.getUint16(offset + 8, true),
      method: view.getUint16(offset + 10, true),
      compressedSize: view.getUint32(offset + 20, true),
      uncompressedSize: view.getUint32(offset + 24, true),
      localHeaderOffset: view.getUint32(offset + 42, true),
    };
    if (entry.compressedSize === ZIP64_MARKER || entry.uncompressedSize === ZIP64_MARKER || entry.localHeaderOffset === ZIP64_MARKER) {
      throw new ZipError(ZIP_ERRORS.UNSUPPORTED, 'ZIP64 항목');
    }
    entries.set(entry.name, entry);
    offset += CENTRAL_HEADER_SIZE + nameLength + extraLength + commentLength;
  }
  return entries;
}

/**
 * deflate로 압축된 데이터를 푼다. 푼 크기가 maxBytes를 넘으면 멈춘다. (압축 폭탄 방지)
 * @param {Uint8Array} data
 * @param {number} maxBytes
 * @returns {Promise<Uint8Array>}
 */
async function inflateRaw(data, maxBytes) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel();
        throw new ZipError(ZIP_ERRORS.TOO_LARGE, '압축을 푼 크기가 한도를 넘음');
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof ZipError) throw error;
    throw new ZipError(ZIP_ERRORS.CORRUPT, `압축 풀기 실패: ${error?.name}`);
  }
  const output = new Uint8Array(total);
  let position = 0;
  for (const chunk of chunks) {
    output.set(chunk, position);
    position += chunk.length;
  }
  return output;
}

/**
 * zip 안의 파일 하나를 꺼낸다.
 * @param {Uint8Array} bytes zip 전체
 * @param {ZipEntry} entry
 * @param {number} maxBytes 푼 크기 한도
 * @returns {Promise<Uint8Array>}
 */
export async function readZipEntry(bytes, entry, maxBytes) {
  if (entry.flags & FLAG_ENCRYPTED) throw new ZipError(ZIP_ERRORS.ENCRYPTED, `암호가 걸린 항목: ${entry.name}`);
  if (entry.uncompressedSize > maxBytes) throw new ZipError(ZIP_ERRORS.TOO_LARGE, `${entry.name} 크기가 한도를 넘음`);

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = entry.localHeaderOffset;
  if (start + LOCAL_HEADER_SIZE > bytes.length || view.getUint32(start, true) !== SIGNATURES.LOCAL_FILE) {
    throw new ZipError(ZIP_ERRORS.CORRUPT, `${entry.name} 위치가 맞지 않음`);
  }
  const dataStart = start + LOCAL_HEADER_SIZE + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > bytes.length) throw new ZipError(ZIP_ERRORS.CORRUPT, `${entry.name} 데이터가 잘림`);
  const data = bytes.subarray(dataStart, dataEnd);

  if (entry.method === METHOD_STORED) return data;
  if (entry.method === METHOD_DEFLATE) return inflateRaw(data, maxBytes);
  throw new ZipError(ZIP_ERRORS.UNSUPPORTED, `압축 방식 ${entry.method}`);
}
