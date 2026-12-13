# vendor

사용자와 합의한 외부 라이브러리만 둔다. (AGENTS.md 3.1) 파일은 받은 그대로 두고 고치지 않는다.

## pdfjs — PDF에서 글 꺼내기

| 항목 | 내용 |
|---|---|
| 라이브러리 | PDF.js (Mozilla) |
| 버전 | 6.5.438 |
| 라이선스 | Apache-2.0 (`pdfjs/LICENSE`). cMap 파일은 Adobe의 BSD 형식 라이선스 (`pdfjs/cmaps/LICENSE`) |
| 출처 | https://github.com/mozilla/pdf.js · npm `pdfjs-dist@6.5.438` (https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz) |
| 받은 파일 확인 | npm이 밝힌 sha512와 일치 (`sha512-vg8Pw1x+AFKy4AMDvhuWl5c…`) |
| 합의 | 2026-12-13, PDF 요약(3단계)을 위해 승인받음 |

### 넣은 파일 (약 1.9MB)
| 파일 | 원래 위치 | 크기 | 쓰임 |
|---|---|---|---|
| `pdfjs/pdf.min.mjs` | `build/pdf.min.mjs` | 474KB | 본체 (ES 모듈) |
| `pdfjs/pdf.worker.min.mjs` | `build/pdf.worker.min.mjs` | 1.27MB | PDF를 해석하는 워커. 본체와 버전이 정확히 같아야 한다 |
| `pdfjs/cmaps/` 24개 | `cmaps/` 중 `Adobe-Korea1-*`, `KSC*`, `UniKS-*` | 160KB | 글자 대응표가 없는 옛 한국어 PDF용 |
| `pdfjs/LICENSE`, `pdfjs/cmaps/LICENSE` | 같은 이름 | | 라이선스 |

sha256: `pdf.min.mjs` 3a88402882cfa3e7e72c2c9b5149f52f0f88baf1c5b62aa11a41abdbc2072440, `pdf.worker.min.mjs` 1e64c8240e54735ec5913b37acd5134747799cb8c6bb3777c70adbc01232d2aa

### 넣지 않은 파일과 이유
- `wasm/`(그림 해독, 스크립트 실행), `standard_fonts/`, `iccs/`: 글자 꺼내기에 필요 없다. 그래서 `useWasm: false`로 부른다.
- `pdf.sandbox`, `pdf.renderer`, `web/`(뷰어), `.map` 파일: 쓰지 않는다.
- 한국어가 아닌 cMap: 필요해지면 같은 버전에서 더 넣는다.

### 확인한 것 (MV3)
- 코드에 `eval(`과 `new Function(` 호출이 없다. 확장프로그램 기본 CSP(`script-src 'self' 'wasm-unsafe-eval'`)를 건 페이지에서 위반 없이 글을 꺼냈다.
- 원격 코드를 불러오지 않는다. 워커와 cMap은 확장프로그램 안의 파일 주소로 넘긴다.
- `.min` 파일은 압축(minify)만 한 것으로, 웹 스토어 정책에서 허용된다. (난독화 아님)

### 버전을 바꿀 때
본체와 워커를 같은 버전으로 함께 바꾸고, 이 문서의 버전·sha·크기를 고친 뒤 PDF 시험(텍스트 PDF, 스캔 PDF, 암호 PDF, 깨진 파일)을 다시 한다.
