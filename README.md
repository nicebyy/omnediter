# ⚡ OMNI//EDITER

> **Cyberpunk Multi-Format Desktop Document Studio**  
> Markdown 좌우 분할 편집 · Adobe Acrobat 스타일 PDF 병합/편집/인쇄 · 한글(HWP/HWPX) · PowerPoint(PPTX) 올인원 데스크톱 문서 편집기

---

## ✨ 주요 핵심 기능

1. **LEAF-READER 감성 + 사이버펑크 넷러너 워크스페이스**
   - `nicebyy.github.io` 기반 딥 다크(`#05070e`) & 네온 시안(`#00f3ff`)·네온 핑크(`#ff007f`)·네온 그린(`#00ff9d`) HUD 테마
   - 접이식 좌측 사이드바(실시간 문서 목차 TOC + 최근 연 문서 + 빠른 생성)
   - 심플한 사이버펑크 벡터 아이콘(`assets/icon.svg`, `assets/icon.ico`, `assets/icon.png`)
2. **Markdown 좌우 분할 편집 & 실시간 프리뷰 (`CodeMirror 6` + `marked` + `highlight.js` + `KaTeX` + `DOMPurify`)**
   - 좌측 에디터 / 우측 실시간 렌더링 분할 뷰(`Split View`), 편집 전용, 미리보기 전용 전환
   - 스크롤 동기화, GFM 표/체크박스, 코드 신택스 하이라이팅, LaTeX 수식(`$...$`, `$$...$$`), XSS 새니타이즈
3. **Adobe Acrobat 스타일 PDF 편집 & 병합 (`pdf-lib` + `pdfjs-dist`)**
   - **PDF 이어붙이기(Merge)**: 다중 PDF 파일 결합 및 기존 문서에 추가 병합
   - **페이지 편집**: 페이지 순서 이동, 90° 좌/우 회전, 페이지 삭제/복원, 단일 페이지 추출 저장(Split)
   - **주석 & 워터마크**: 텍스트 주석 및 대각선 워터마크 삽입
   - **인쇄 & PDF 내보내기**: 깨끗한 백지(`@media print`) 인쇄 및 Electron `printToPDF` 지원
4. **한글(`.hwp`, `.hwpx`) 편집기 (`cfb` + `pako` + `jszip`)**
   - HWP5 바이너리(`BodyText/Section*`) 및 HWPX(`Contents/section*.xml`) 파싱
   - 제목·본문·인용구·편집 가능한 표(Table) 블록 에디터 및 표준 `.hwpx` / `.md` 내보내기
5. **PowerPoint(`.pptx`) 슬라이드 편집기 (`jszip` + `pptxgenjs`)**
   - 좌측 슬라이드 소터(추가, 복제, 삭제) + 16:9 캔버스 텍스트/네온 박스 편집 + 발표자 노트 + `.pptx` 저장
6. **실시간 자동저장 & 다국어(KO/EN)**
   - 디바운스(`800ms`) 실시간 디스크 자동저장 + `localStorage` 크래시 복구 임시저장
   - 한국어(`ko`) / 영어(`en`) 실시간 전환

---

## 🏗️ 프로젝트 디렉터리 구조

```text
omnediter/
├── .github/workflows/release.yml   # main push 시 테스트·빌드·Windows 릴리스 자동화
├── assets/                         # 앱 아이콘 (icon.svg, icon.png, icon.ico)
├── electron/
│   ├── main.ts                     # Electron 메인 프로세스 (파일 I/O, PDF 병합, 인쇄 IPC)
│   └── preload.ts                  # contextBridge 보안 API (window.omniAPI)
├── scripts/
│   └── generate-icon.mjs           # PNG/ICO 아이콘 생성기
├── src/
│   ├── components/                 # TopBar, Sidebar, EmptyState, StatusBar
│   ├── constants/                  # theme.ts, config.ts (하드코딩 방지 상수 중앙화)
│   ├── core/                       # 순수 비즈니스 로직 (markdown, pdfEngine, hwpEngine, pptEngine, autosave)
│   ├── locales/                    # ko.ts, en.ts, index.ts (i18n)
│   ├── storage/                    # draftStore.ts, appStore.ts (Zustand)
│   ├── types/                      # document.ts, electron.ts
│   ├── utils/                      # fileType.ts
│   └── views/                      # MarkdownView, PdfView, HwpView, PptView
└── tests/                          # Vitest 단위 테스트 스위트
```

---

## 🛠️ 개발 및 빌드 명령어

```bash
# 의존성 설치
npm install

# 개발 모드 실행 (Vite + Electron)
npm run dev:electron

# 단위 테스트 실행
npm test

# 프로덕션 빌드 검증
npm run build

# Windows 인스톨러(NSIS) & 포터블(.exe) 패키징
npm run dist
```

---

## 🚀 Git & 자동 릴리스 파이프라인

- **브랜치 전략**: `main`(프로덕션 릴리스) ← `develop`(통합 개발) ← `feature/*`
- **자동 배포**: `main` 브랜치에 병합/푸시 시 `.github/workflows/release.yml`이 자동으로 테스트(`npm test`), 빌드(`npm run build`), Windows 설치형/포터블 `.exe` 패키징, SHA256 체크섬 생성 및 GitHub Release를 발행합니다.
- **로컬 AI 규칙 격리**: `GEMINI.md`, `RULES.md`, `AGENTS.md` 등 AI 관련 문서는 `.gitignore`에 의해 로컬에만 유지되며 Git에 커밋되지 않습니다.
