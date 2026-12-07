# Frontend Guidelines (`frontend/`)

## Stack & Tooling
- **Framework**: React 19, Vite 8, React Router DOM 7
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`), custom tokens in `src/index.css`
- **Charts & Icons**: `recharts`, `lucide-react`
- **HTTP & Uploads**: `axios` (`src/api.js`, `src/api/live.js`, `src/api/coach.js`), `react-dropzone`
- **Linter**: `oxlint` (`.oxlintrc.json`) — `react/rules-of-hooks` is an error; `react/only-export-components` is a warning.

## Source Layout
- `src/App.jsx` — Theme context (`iq-theme-v2`, dark-first Red Noir) and routes (`/`, `/analyze`, `/live-interview`, `/coach`, `/history`, `/progress`, `/interview/:id`, `/settings`).
- `src/api.js`, `src/api/live.js`, `src/api/coach.js` — Backend API clients.
- `src/language.js` — `preferredLanguage()` reads `iq-defaults` from `localStorage` (`en-US` or `vi-VN`).
- `src/components/` — Shared UI components and `components/live/` hooks (`useAnswerRecorder.js`, `useSpeechRecognition.js`).
- `src/pages/` — Route pages.

## Conventions
- **Never hardcode backend URLs**: Use `api` / `apiUrl(path)` from `src/api.js` so both local Vite proxy (`/api` -> `localhost:8000`) and Vercel (`VITE_API_URL`) work seamlessly.
- **Guard external/API responses**: Always validate array/object shapes from API responses before `.map()`/`.filter()` (see `LiveInterviewPage.jsx` dataset/filter guards).
- **Theme & UI**: Match the Red Noir design system in `../design-system/interviewiq/MASTER.md`.
- **Verification**: After any change in `frontend/`, run:
  ```bash
  cd frontend && npm run lint && npm run build
  ```
