# Customer Intelligence Platform

A full-stack enterprise analytics platform integrating transaction-level customer segmentation, churn prediction, explainable AI (SHAP), and model lifecycle governance.

---

## 1. Project Architecture & Current Implementation Status

The platform is developed in modular, verified increments:

- **Frontend (`frontend/`):** React 19, TypeScript, Tailwind CSS, Vite 8 development server running on port `3000`. Features real backend connectivity monitoring, dataset selector synchronized with PostgreSQL metadata, and system topology preferences.
- **Backend (`backend/`):** NestJS REST API runtime running on Node.js 26 (port `3001`). Features Prisma ORM, CORS configuration, centralized error handling, and structured modules:
  - `HealthModule`: Liveness (`GET /api/health`) and database readiness (`GET /api/health/ready`).
  - `SettingsModule`: Persistent user preferences (`GET/PUT /api/settings`) and live service topology probes (`GET /api/services`, `POST /api/services/:id/ping`).
  - `DatasetsModule`: Dataset metadata registration and listing (`GET /api/datasets`, `GET /api/datasets/:keyOrId`).
- **Database:** PostgreSQL 18 running in a dedicated Docker container (`cip-postgres`) on host port `5433` with data stored on a persistent named Docker volume (`cip_postgres_data`).
- **ML Services & Notebooks (`notebooks/`, `ml-service/`):**
  - **Status: Pre-Notebook Readiness.**
  - Model training, exploratory data analysis, and the Python ML inference service are **not yet implemented**.
  - All experimental data science is designed to be performed independently by the student in Jupyter notebooks following [`docs/notebook-contract.md`](./docs/notebook-contract.md).

---

## 2. Prerequisites & Local Environment

- **Node.js:** `v26.x`
- **Docker & Docker Compose:** Docker `29.x`+, Compose `v5.x`+
- **Host OS:** Linux (Fedora 44 / Red Hat family, or Ubuntu/Debian)

---

## 3. Getting Started

### 3.1 Start the PostgreSQL Database

Start the isolated PostgreSQL container using Docker Compose:

```bash
docker compose up -d postgres
```

Verify that the container is healthy:

```bash
docker ps --filter "name=cip-postgres"
```

### 3.2 Configure the Backend Environment

In `backend/`, copy the example environment configuration:

```bash
cd backend
cp .env.example .env
```

Ensure `backend/.env` points to the dedicated port `5433`:

```ini
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
POSTGRES_PORT=5433
DATABASE_URL="postgresql://cip_user:cip_dev_password@localhost:5433/customer_intelligence?schema=public"
```

Apply migrations and generate the Prisma client:

```bash
npx prisma migrate dev
```

### 3.3 Start the Backend Service

```bash
npm run start:dev
```

The NestJS backend will listen on `http://localhost:3001`. You can verify liveness:

```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/health/ready
curl http://localhost:3001/api/datasets
```

### 3.4 Start the Frontend Application

In a separate terminal:

```bash
cd frontend
npm run dev
```

The Vite development server will open at `http://localhost:3000`. API requests to `/api` are automatically proxied to the backend at port `3001`.

---

## 4. Dataset Foundations & Next Notebook Steps

The platform manages two independent analytics pipelines:

1. **Retail Customer Segmentation (`uci-online-retail`):**
   - **Source:** [UCI Machine Learning Repository — Online Retail](https://archive.ics.uci.edu/dataset/352/online+retail)
   - **License:** CC BY 4.0
   - **Pipeline Task:** Transaction cleaning, RFM customer aggregation, and K-Means clustering in `notebooks/01_retail_segmentation.ipynb`.
2. **Customer Churn Prediction (`ibm-telco-churn`):**
   - **Source:** [IBM Telco Customer Churn](https://community.ibm.com/community/user/businessanalytics/blogs/steven-macko/2019/07/11/telco-customer-churn)
   - **License:** IBM Community Permissive / Educational
   - **Pipeline Task:** Leakage prevention, numeric coercion, stratified holdout evaluation (ROC-AUC), and SHAP explainability in `notebooks/02_churn_prediction.ipynb`.

Before starting model training, review the technical specifications, data hygiene rules, and artifact export formats in [`docs/notebook-contract.md`](./docs/notebook-contract.md).

---

## 5. Verification Commands

Run the full automated test and build suite:

```bash
# Backend unit tests
cd backend && npm run test

# Backend E2E tests (in Docker container)
docker run --rm --network customer-intelligence-platform_default \
  -v "$(pwd)/backend:/app" -w /app \
  -e DATABASE_URL="postgresql://cip_user:cip_dev_password@cip-postgres:5432/customer_intelligence?schema=public" \
  node:26-alpine npm run test:e2e

# Frontend lint & production build
cd ../frontend && npm run lint && npm run build
```
