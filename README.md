# GDGoC_project_frontend_repository

GDGoC 팀 1234의 동국대 캠퍼스 AI 챗봇 · 길안내 · 내 시간표 웹 프론트엔드 저장소.

- 스택: React 18, TypeScript, Vite, Zustand, TanStack Query, Tailwind CSS v4, Leaflet, Firebase Auth
- 백엔드 API 서버(FastAPI, 기본 `/api/v1`)와 연동한다.

## 빠른 시작

```bash
npm install
npm run dev      # http://localhost:5173
```

## 폴더 구조

단방향 계층 구조(`app → pages → widgets → features → shared`)를 따른다.

```text
src/
├── app/        # 진입점(main.tsx), App.tsx(QueryClientProvider), 전역 스타일(tailwind.css, styles.css)
├── pages/      # 페이지 레이아웃 (GuideWorkspacePage)
├── widgets/    # 독립 화면 블록 (nav-sidebar, chat-panel, map-2d-viewer, building-detail, timetable-panel, portal-artifact 등)
├── features/   # 유저 인터랙션 및 비즈니스 로직 (chat-assistant 등)
└── shared/     # 공통 모듈 (api, store, types, ui, data)
```

## 주요 문서

- [시작하기](docs/시작하기.md): 개발 환경 세팅, 환경변수, 명령어, 배포
- [CLAUDE.md](CLAUDE.md): AI 도구 작업 규칙 및 코드 컨벤션
