# Customer Intelligence Platform — Frontend

React 19 + TypeScript + Vite + Tailwind CSS workbench for live churn prediction, SHAP explainability, dataset profiling, and model evaluation.

## Local Development

```bash
cp .env.example .env
npm install
npm run dev
```

The dev server starts on `http://localhost:3000` and proxies `/api/*` requests to `BACKEND_URL` (default `http://localhost:3001`).

## Scripts

- `npm run dev` — Start Vite development server
- `npm run lint` — Type-check with TypeScript (`tsc --noEmit`)
- `npm run build` — Build production static bundle into `dist/`
