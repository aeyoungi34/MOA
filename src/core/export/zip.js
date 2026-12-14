/**
 * 압축하지 않는(저장 방식) zip 파일을 만든다. Word(.docx)와 한글(.hwpx)은 zip 안에 XML을 담은 형식이다.
 * 라이브러리 없이 쓰기 위해 압축은 하지 않는다. 요약 글은 작아서 크기 차이가 거의 없다.
 * (zip 구조: PKWARE APPNOTE의 로컬 헤더 → 중앙 디렉터리 → 끝 레코드)
 */

const ZIP_SIGNATURES = Object.freeze({
  LOCAL: 0x04034b50,
  CENTRAL: 0x02014b50,
  END: 0x06054b50,
});
const ZIP_VERSION = 20;
// 11번 비트: 파일 이름이 UTF-8이라는 표시
const UTF8_FLAG = 0x0800;
const DOS_EPOCH_YEAR = 1980;

/** CRC-32 표 (다항식 0xEDB88320). 처음 한 번만 만든다. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/**
 * @param {Uint8Array} bytes
 * @returns {number}
 */
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * zip에 적는 날짜·시각 (MS-DOS 형식, 2초 단위).
 * @param {Date} date
 * @returns {{ time: number, date: number }}
 */
function toDosDateTime(date) {
  const year = Math.max(date.getFullYear(), DOS_EPOCH_YEAR);
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - DOS_EPOCH_YEAR) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/**
 * @typedef {Object} ZipEntry
 * @property {string} name 경로 (예: word/document.xml)
 * @property {string | Uint8Array} data 글이면 UTF-8로 바꿔 넣는다
 */

/**
 * @param {ZipEntry[]} entries 적힌 순서대로 넣는다 (한글 파일은 mimetype이 맨 앞이어야 한다)
 * @param {Date} modifiedAt
 * @returns {Uint8Array}
 */
export function createZip(entries, modifiedAt) {
  const encoder = new TextEncoder();
  const stamp = toDosDateTime(modifiedAt);
  const files = entries.map((entry) => {
    const name = encoder.encode(entry.name);
    const data = typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
    return { name, data, crc: crc32(data) };
  });

  const localSize = files.reduce((sum, file) => sum + 30 + file.name.length + file.data.length, 0);
  const centralSize = files.reduce((sum, file) => sum + 46 + file.name.length, 0);
  const bytes = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(bytes.buffer);
  let offset = 0;
  const u16 = (value) => { view.setUint16(offset, value, true); offset += 2; };
  const u32 = (value) => { view.setUint32(offset, value, true); offset += 4; };
  const put = (data) => { bytes.set(data, offset); offset += data.length; };
  // 로컬 헤더와 중앙 디렉터리가 같은 순서로 같은 값을 적는다.
  const common = (file) => {
    u16(ZIP_VERSION);
    u16(UTF8_FLAG);
    u16(0); // 압축 방식: 저장(0)
    u16(stamp.time);
    u16(stamp.date);
    u32(file.crc);
    u32(file.data.length);
    u32(file.data.length);
    u16(file.name.length);
    u16(0); // 추가 필드 길이
  };

  const localOffsets = files.map((file) => {
    const start = offset;
    u32(ZIP_SIGNATURES.LOCAL);
    common(file);
    put(file.name);
    put(file.data);
    return start;
  });

  const centralStart = offset;
  files.forEach((file, index) => {
    u32(ZIP_SIGNATURES.CENTRAL);
    u16(ZIP_VERSION); // 만든 버전
    common(file);
    u16(0); // 설명 길이
    u16(0); // 디스크 번호
    u16(0); // 내부 속성
    u32(0); // 외부 속성
    u32(localOffsets[index]);
    put(file.name);
  });

  // 중앙 디렉터리 크기는 미리 계산한 값을 쓴다. (끝 레코드를 쓰는 중에 offset으로 재면 12바이트가 더 붙는다)
  u32(ZIP_SIGNATURES.END);
  u16(0);
  u16(0);
  u16(files.length);
  u16(files.length);
  u32(centralSize);
  u32(centralStart);
  u16(0);
  return bytes;
}
