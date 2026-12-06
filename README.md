# Customer Intelligence Platform

A full-stack, containerized customer analytics and retention workbench integrating live **Customer Churn Prediction**, **SHAP Explainability** (global feature importance & per-customer attribution), **CSV Data Quality Profiling**, **Batch Scoring**, and **Retention Scenario Simulation**.

---

## 1. Project Overview & Architecture

The platform follows a decoupled four-service microservice architecture:

```text
┌─────────────────────────┐      /api/*      ┌──────────────────────────┐      HTTP/JSON      ┌───────────────────────────┐
│   Frontend Workbench    │ ───────────────▶ │    Backend API Gateway   │ ──────────────────▶ │     Python ML Service     │
│  React 19 + Vite/Nginx  │                  │   NestJS 11 + Prisma 6   │                     │   FastAPI + scikit-learn  │
│       Port :3000        │                  │        Port :3001        │                     │         Port :8000        │
└─────────────────────────┘                  └──────────────────────────┘                     └───────────────────────────┘
                                                           │
                                                           ▼
                                             ┌──────────────────────────┐
                                             │   PostgreSQL 18 (DB)     │
                                             │  Migrations & Lineage    │
                                             │  Host :5433 / Net :5432  │
                                             └──────────────────────────┘
```

### Core Capabilities
- **System Overview & Telemetry (`/api/health`, `/api/services`, `/api/settings`):** Real-time liveness and database readiness probes, microservice latency monitoring, and persistent platform preferences.
- **Live Churn Prediction (`/api/churn/predict`, `/api/churn/predict/batch`, `/api/churn/history`):** Scores individual customer profiles or batch datasets across 12 features using an exported tuned `HistGradientBoostingClassifier` pipeline and persists prediction runs in PostgreSQL.
- **Explainable AI (`/api/churn/explain`, `/api/models/feature-importance`):** Computes local per-customer SHAP explanations and exposes global mean absolute SHAP feature rankings.
- **Dataset Ingestion & Profiling (`/api/datasets/upload`, `/api/datasets/:keyOrId/churn/predict`):** Profiles uploaded `.csv` files (row/column counts, nulls, duplicates, schema validation) and runs batch churn inference.
- **Model Evaluation & Scenario Simulation (`/api/models/evaluation`, `/api/scenarios/simulate`):** Displays held-out test metrics, confusion matrix outcomes, benchmark comparisons, and retention campaign ROI simulations.

---

## 2. Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Nginx (container runtime) |
| **Backend API** | NestJS 11, TypeScript, Prisma ORM 6, `class-validator`, `class-transformer` |
| **Database** | PostgreSQL 18 |
| **ML Microservice** | Python 3.12, FastAPI, Pydantic v2, scikit-learn 1.6.1, SHAP 0.54.1, pandas, NumPy, joblib, Uvicorn |
| **Testing & Tooling** | Jest, Supertest, Pytest, FastAPI `TestClient`, TypeScript (`tsc --noEmit`) |
| **Infrastructure** | Docker, Multi-stage Dockerfiles, Docker Compose |

---

## 3. Project Structure

```text
customer-intelligence-platform/
├── Ai/                             # Python FastAPI ML inference & SHAP service
│   ├── app/                        # FastAPI entrypoint, model loader, schemas, prediction & SHAP services
│   ├── deployment/                 # Exported joblib model pipeline, metadata JSONs, and SHAP background artifacts
│   ├── tests/                      # Pytest API & validation test suite
│   ├── customer-churn.ipynb        # Model training, evaluation & artifact export notebook
│   ├── Dockerfile                  # Production ML service container image
│   ├── .dockerignore
│   ├── .env.example
│   └── requirements.txt
├── backend/                        # NestJS REST API gateway & Prisma ORM
│   ├── prisma/                     # Prisma schema and PostgreSQL migrations
│   ├── src/
│   │   ├── churn/                  # Single, batch, explainability & history endpoints
│   │   ├── common/                 # Global HTTP exception filter
│   │   ├── datasets/               # Dataset catalog, CSV upload profiling & batch scoring
│   │   ├── health/                 # Liveness & DB readiness probes
│   │   ├── ml-client/              # Typed HTTP client for the FastAPI ML service
│   │   ├── models/                 # Model metadata, evaluation & feature importance endpoints
│   │   ├── prisma/                 # Prisma client lifecycle & health checks
│   │   ├── scenarios/              # Retention campaign ROI simulator
│   │   └── settings/               # Persistent platform settings & service topology probes
│   ├── test/                       # End-to-end (E2E) test suite
│   ├── Dockerfile                  # Multi-stage production backend image
│   ├── .dockerignore
│   └── .env.example
├── frontend/                       # React 19 + Vite workbench UI
│   ├── src/
│   │   ├── api/                    # Typed REST API client modules
│   │   ├── components/             # Header & responsive Sidebar navigation
│   │   └── views/                  # Overview, Churn Analysis, Model Evaluation, Datasets & Segmentation views
│   ├── Dockerfile                  # Multi-stage Vite build + Nginx reverse proxy image
│   ├── nginx.conf                  # Static asset serving & /api/* proxy to backend
│   ├── .dockerignore
│   └── .env.example
├── docs/                           # Architecture, dataset & notebook contracts
├── docker-compose.yml              # Full-stack service orchestration
├── .env.example                    # Root environment variables template
└── .gitignore
```

---

## 4. Prerequisites & Local Setup

### Prerequisites
- **Docker & Docker Compose** (Docker Compose v2+)
- **Node.js** `v22+` and `npm` (for running backend/frontend outside Docker)
- **Python 3.12** (recommended for `Ai/`, matching the `scikit-learn==1.6.1` serialized model)

### 4.1 Clone & Configure Environment Variables

```bash
git clone <repository-url>
cd customer-intelligence-platform

# Create root .env for Docker Compose and set a strong POSTGRES_PASSWORD
cp .env.example .env
```

Edit `.env` and update `POSTGRES_PASSWORD` (and the matching password inside `DATABASE_URL`). Never commit `.env` files to Git.

### 4.2 Run Services Locally (Without Full Docker Stack)

1. **Start PostgreSQL:**
   ```bash
   docker compose up -d postgres
   ```

2. **Start the Python ML Service (`Ai/`):**
   ```bash
   cd Ai
   cp .env.example .env
   python3.12 -m venv .venv
   source .venv/bin/activate        # Windows: .venv\Scripts\activate
   pip install -r requirements.txt
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```
   - Swagger Docs: `http://localhost:8000/docs`
   - Health Check: `http://localhost:8000/health`

3. **Start the NestJS Backend (`backend/`):**
   ```bash
   cd backend
   cp .env.example .env
   # Ensure POSTGRES_PASSWORD and DATABASE_URL in backend/.env match your root .env
   npm ci
   npx prisma generate
   npx prisma migrate deploy
   npm run start:dev
   ```
   - API Base URL: `http://localhost:3001/api`
   - Readiness Check: `http://localhost:3001/api/health/ready`

4. **Start the React Frontend (`frontend/`):**
   ```bash
   cd frontend
   cp .env.example .env
   npm ci
   npm run dev
   ```
   - Application UI: `http://localhost:3000` (Vite proxies `/api/*` requests to `BACKEND_URL`)

---

## 5. Running with Docker

To build and launch the entire stack (**PostgreSQL + ML Service + Backend + Frontend**) in one command:

```bash
# 1. Create and configure your environment file
cp .env.example .env
# Edit .env and set POSTGRES_PASSWORD to a secure value

# 2. Build and start all services
docker compose up --build -d

# 3. Check container health and logs
docker compose ps
docker compose logs -f
```

Once healthy, access:
- **Frontend Workbench:** `http://localhost:3000`
- **Backend API:** `http://localhost:3001/api/health`
- **ML Service Docs:** `http://localhost:8000/docs`

To stop all containers (preserving database and upload volumes):
```bash
docker compose down
```

---

## 6. Verification & Testing

```bash
# Validate Docker Compose configuration
docker compose config

# Backend unit tests and build
cd backend && npm run build && npm run test

# Frontend TypeScript check and production build
cd frontend && npm run lint && npm run build

# ML Service API tests (inside Ai/ virtual environment)
cd Ai && pytest -q
```

---

## 7. Current Status / Roadmap

- **Core Platform — Complete:**
  - PostgreSQL schema & Prisma migrations
  - NestJS REST API gateway (`health`, `settings`, `datasets`, `churn`, `models`, `scenarios`)
  - Python FastAPI ML inference service (`HistGradientBoostingClassifier`) with global & per-customer SHAP explainability
  - Full React workbench UI (Overview, Live Churn Analysis, Model Evaluation, Dataset Upload & Quality Profiler)
  - Multi-stage Dockerfiles and Docker Compose orchestration
- **Pending / In Progress:**
  - **Customer Segmentation (`retail-segmentation`):** Unsupervised K-Means clustering across RFM features is currently deferred / in progress. The UI placeholder is available under the **Retail Segmentation** view (`frontend/src/views/RetailSegmentationView.tsx`), awaiting training pipeline integration and dedicated ML microservice endpoints.
