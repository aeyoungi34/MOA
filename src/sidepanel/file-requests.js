/**
 * 사이드 패널의 파일 올리기 흐름: 파일을 올리면 읽고, 읽기에 성공하면 바로 요약한다.
 * 원본 파일은 들고 있지 않고, 꺼낸 글과 파일 이름만 패널이 열려 있는 동안 기억한다.
 */
import { SOURCE_MODES } from '../shared/constants.js';
import { logFailure } from '../shared/debug-log.js';
import { checkFileSource, readFileSource } from './file-source.js';

/**
 * @param {Object} options
 * @param {{ fileState: import('./views/file-card.js').FileState }} options.state
 * @param {() => boolean} options.isBusy 요약 중인지
 * @param {() => void} options.refreshSetup
 * @param {(request: import('./summary-flow.js').SummaryRequest) => void} options.summarize
 * @returns {{ handleFile: (file: File) => Promise<void>, summarizeFile: () => void }}
 */
export function createFileHandlers({ state, isBusy, refreshSetup, summarize }) {
  /** 읽어 둔 파일을 지금 고른 형식으로 요약한다. (올리자마자, 또는 [요약하기]를 다시 눌렀을 때) */
  function summarizeFile() {
    if (state.fileState.status !== 'ready' || isBusy()) return;
    const source = state.fileState.value;
    summarize({
      sourceMode: SOURCE_MODES.FILE,
      check: checkFileSource(source),
      title: source.fileName,
      url: '',
      fileName: source.fileName,
    });
  }

  /** @param {File} file */
  async function handleFile(file) {
    // 읽거나 요약하는 동안 올라온 파일은 받지 않는다. (같은 파일이 두 번 와도 요약은 한 번)
    if (isBusy() || state.fileState.status === 'reading') {
      logFailure('읽거나 요약하는 중이라 새 파일을 받지 않음');
      return;
    }
    state.fileState = { status: 'reading', fileName: file.name };
    refreshSetup();
    const result = await readFileSource(file);
    state.fileState = result.ok
      ? { status: 'ready', value: result.value }
      : { status: 'error', error: result.error, fileName: file.name };
    refreshSetup();
    if (result.ok) summarizeFile();
  }

  return { handleFile, summarizeFile };
}

/**
 * 패널 아무 곳에나 파일을 떨어뜨렸을 때 Chrome이 그 파일을 열어 패널 화면을 바꾸지 않게 막는다.
 * (파일 칸 밖에서 놓은 파일은 무시한다)
 */
export function preventStrayFileDrops() {
  const isFileDrag = (event) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
  window.addEventListener('dragover', (event) => {
    // 파일 칸이 이미 받았으면(defaultPrevented) 그대로 둔다. 그 밖에서는 '놓을 수 없음' 표시를 한다.
    if (!isFileDrag(event) || event.defaultPrevented) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'none';
  });
  window.addEventListener('drop', (event) => {
    if (isFileDrag(event)) event.preventDefault();
  });
}
