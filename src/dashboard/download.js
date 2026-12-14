import { DOWNLOAD_URL_REVOKE_DELAY_MS } from '../shared/constants.js';

/**
 * 만든 파일을 내려받는다. 링크(<a download>)를 눌러 브라우저의 기본 내려받기를 쓰므로
 * downloads 권한이 필요 없다. 파일은 기기 안에서 만들어지고 밖으로 보내지 않는다.
 * @param {import('../core/export/export-file.js').ExportFile} file
 */
export function downloadFile(file) {
  const url = URL.createObjectURL(new Blob([file.data], { type: file.mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // 바로 지우면 내려받기가 시작되기 전에 주소가 사라질 수 있어 잠시 뒤에 지운다.
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_REVOKE_DELAY_MS);
}
