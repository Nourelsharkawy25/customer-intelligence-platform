# Customer Intelligence Platform — Notebook Preparation Contract

**Document Version:** 1.0.0 (Pre-Notebook Readiness)  
**Author:** AI Coding Assistant (Antigravity)  
**Target User:** Student / Data Scientist (Responsible for independent ML experiments)  
**Location:** `docs/notebook-contract.md`

---

## 1. Executive Summary & Responsibility Boundaries

The Customer Intelligence Platform decouples infrastructure/engineering responsibilities from experimental data science:

- **AI Coding Agent Responsibilities:** Full-stack engineering, NestJS API gateways, PostgreSQL database schemas and migrations, Prisma ORM, React frontend integration, Docker environment setup, and pipeline contracts.
- **Student Responsibilities:** Dataset acquisition, exploratory data analysis (EDA), data cleaning decisions, feature engineering, notebook experiments, model training, evaluation, tuning, explainability (SHAP), and model artifact generation.

This contract provides the technical specifications, data hygiene rules, evaluation criteria, and artifact export formats required before starting the Jupyter notebooks.

> [!IMPORTANT]
> **Provisional Contract Principle:** All proposed feature lists and preprocessing assumptions in this contract are provisional guidelines. Final feature schemas and transformations must be validated against the real dataset files upon student inspection.

---

## 2. Dataset Ingestion & Directory Conventions

Raw datasets and generated artifacts must reside outside git tracking in accordance with `.gitignore`:

```
customer-intelligence-platform/
├── data/                               # Local raw dataset downloads (Git-ignored)
│   ├── raw/
│   │   ├── online_retail.xlsx          # UCI Online Retail raw download
│   │   └── telco_customer_churn.csv    # IBM Telco Churn raw download
│   └── processed/                      # Intermediary cleaned Parquet files
├── notebooks/                          # Student Jupyter experiment notebooks
│   ├── 01_retail_segmentation.ipynb    # Notebook 1: Unsupervised clustering & RFM
│   └── 02_churn_prediction.ipynb       # Notebook 2: Supervised classification & SHAP
├── storage/                            # Backend lake for versioned model artifacts (Git-ignored)
│   ├── models/
│   │   ├── retail-segmentation/
│   │   └── churn-prediction/
│   └── datasets/
```

---

## 3. Notebook 1: Retail Customer Segmentation (Unsupervised)

### 3.1 Objective
Transform transaction-level e-commerce events into customer-level behavioral profiles, evaluate optimal cluster groupings (e.g. RFM cohorts), and interpret distinct customer segments.

### 3.2 Dataset Identity & License
- **Source:** [UCI Machine Learning Repository — Online Retail Dataset](https://archive.ics.uci.edu/dataset/352/online+retail)
- **License:** Creative Commons Attribution 4.0 International (CC BY 4.0).
- **Format:** Excel (`.xlsx`) or converted CSV.

### 3.3 Transaction Cleaning & Hygiene Rules
1. **Missing Customer Identifiers:**
   - Raw records with `CustomerID` as `NaN` / null cannot be linked to a persistent customer entity.
   - *Rule:* Isolate or drop uncredited transactions for customer-level clustering. Document the row count dropped versus retained.
2. **Cancellations & Credit Notes:**
   - Invoices prefixed with `'C'` (e.g. `C536379`) represent cancellations or returns with negative `Quantity`.
   - *Rule:* Net out cancellations against corresponding original purchases where identifiable, or compute a dedicated customer-level metric: `cancellation_rate` and `net_spend`. Do not blindly take absolute values.
3. **Anomalous & Zero Prices:**
   - Transactions with `UnitPrice <= 0` or negative quantities without a cancellation code indicate inventory adjustments, write-offs, or damaged goods.
   - *Rule:* Filter out non-customer inventory adjustment records (e.g. `StockCode = 'D'`, `'POST'`, `'DOT'`).
4. **Duplicate Records:**
   - Identify and deduplicate exact repeated invoice rows.

### 3.4 Aggregation: From Transactions to Customer Entity
The clustering algorithm operates on **customers**, not raw transaction rows. Aggregate rows by `CustomerID`:

| Feature Name | Type | Description | Provisional Definition |
| :--- | :--- | :--- | :--- |
| `customer_id` | `String / Int` | Unique customer identifier | Grouping key |
| `recency_days` | `Float` | Days since customer's last invoice | $\text{Snapshot Date} - \max(\text{InvoiceDate})$ |
| `frequency_orders`| `Int` | Total distinct invoices placed | $\text{CountDistinct}(\text{InvoiceNo})$ |
| `monetary_total` | `Float` | Total net monetary spend | $\sum(\text{Quantity} \times \text{UnitPrice})$ |
| `avg_basket_value`| `Float` | Average transaction spend | $\frac{\text{monetary\_total}}{\text{frequency\_orders}}$ |
| `total_items_bought`| `Int` | Aggregate count of items purchased | $\sum(\text{Quantity})$ |
| `cancellation_count`| `Int` | Number of cancelled orders | $\text{CountDistinct}(\text{InvoiceNo with 'C'})$ |
| `tenure_days` | `Float` | Customer relationship lifetime | $\max(\text{InvoiceDate}) - \min(\text{InvoiceDate})$ |

### 3.5 Unsupervised Modeling & Validation Strategy
1. **Distribution Skewness:** Financial features (`monetary_total`, `recency_days`) typically exhibit heavy right skew. Apply $\log_{1p}$ or PowerTransformer prior to distance-based algorithms.
2. **Feature Scaling:** Apply `StandardScaler` to ensure zero mean and unit variance.
3. **Clustering Algorithms:**
   - Baseline: K-Means with $k \in [2, 8]$.
   - Exploration: Agglomerative Hierarchical Clustering or DBSCAN to detect density outliers.
4. **Validation Metrics:**
   - **Silhouette Score:** Target $> 0.40$ (subject to real distribution).
   - **Elbow Method:** Inertia / Sum of Squared Errors across $k$.
   - **Davies-Bouldin Index:** Lower indicates better separation.
5. **Segment Interpretation:** Profile each cluster by mean Recency, Frequency, and Monetary spend (e.g., *Champions*, *At-Risk High Spenders*, *Recent Low-Value*, *Lost Customers*).

---

## 4. Notebook 2: Customer Churn Prediction (Supervised)

### 4.1 Objective
Predict individual customer churn probability within a telecommunications subscription service and extract explainable feature importance values (SHAP).

### 4.2 Dataset Identity & License
- **Source:** [IBM Telco Customer Churn](https://community.ibm.com/community/user/businessanalytics/blogs/steven-macko/2019/07/11/telco-customer-churn)
- **License:** IBM Community Permissive / Educational.
- **Format:** CSV or Parquet.

### 4.3 Data Hygiene & Leakage Prevention Rules
1. **Target Variable Definition:**
   - Column: `Churn` (`'Yes'` = 1, `'No'` = 0).
   - Verify class distribution (typically $\approx 26.5\%$ churn rate, positive imbalance).
2. **Numeric Type Coercion:**
   - In raw Telco data, `TotalCharges` is often typed as `object` because newly joined customers (`tenure == 0`) contain blank spaces (`" "`).
   - *Rule:* Coerce `TotalCharges` to float (`pd.to_numeric(..., errors='coerce')`). For records where `tenure == 0`, impute `TotalCharges = 0.0`.
3. **Identifier Leakage:**
   - `customerID` is an arbitrary identifier. Drop before model fitting to prevent memorization.
4. **Strict Train/Holdout Separation:**
   - Execute `train_test_split(..., test_size=0.20, stratify=y, random_state=42)` **before** any fitting, scaling, target encoding, or imputation.
   - Fit transformers strictly on the train partition; apply `.transform()` on holdout and inference data.

### 4.4 Candidate Models & Evaluation Gates
1. **Candidate Architectures:**
   - Baseline: `LogisticRegression` (with balanced class weights).
   - Tree Ensemble: `RandomForestClassifier`.
   - Gradient Boosting: `XGBClassifier` or `LGBMClassifier`.
2. **Evaluation Metrics (Threshold-Independent & Decision-Centric):**
   - **Primary Metric:** **ROC-AUC** (Area Under the ROC Curve). Platform preference gate default $\ge 0.85$.
   - **Secondary Metric:** **PR-AUC / Average Precision** (critical for imbalanced churn identification).
   - **Operational Metric:** F1-Score, Precision, and Recall at configurable probability decision thresholds (e.g. $\tau \in [0.30, 0.50]$).
3. **Explainability & Attribution:**
   - Train a SHAP Explainer (`TreeExplainer` for trees, `LinearExplainer` for logistic regression).
   - Extract global feature importance (mean absolute SHAP) and local waterfall force plots.

---

## 5. Model Pipeline Export & Artifact Verification Contract

Once models are validated in notebooks, they must be saved in a standardized format so the future Python ML service and NestJS backend can load and serve them without code duplication.

### 5.1 Export Artifact Structure
For each trained model, the notebook must write the following files to `storage/models/<pipeline_id>/`:

```
storage/models/<pipeline_id>/
├── pipeline.joblib          # Scikit-learn Pipeline object containing transformers + estimator
├── metadata.json            # Model lineage, features, hyperparameters, and holdout metrics
└── test_sample.json         # Real 5-row test batch with known expected predictions for verification
```

### 5.2 Model Metadata Schema (`metadata.json`)
The metadata JSON file must adhere to this contract:

```json
{
  "model_id": "churn-xgboost-v1",
  "pipeline": "churn-prediction",
  "algorithm": "XGBClassifier",
  "version": "1.0.0",
  "created_at": "2026-10-20T00:00:00Z",
  "framework": {
    "scikit_learn": "1.6.0",
    "python": "3.12"
  },
  "features": [
    { "name": "tenure", "type": "int" },
    { "name": "MonthlyCharges", "type": "float" },
    { "name": "TotalCharges", "type": "float" },
    { "name": "Contract", "type": "string" },
    { "name": "InternetService", "type": "string" }
  ],
  "target": {
    "name": "Churn",
    "positive_class": 1,
    "negative_class": 0
  },
  "metrics": {
    "holdout_roc_auc": 0.865,
    "holdout_pr_auc": 0.642,
    "holdout_f1": 0.618,
    "optimal_threshold": 0.42
  }
}
```

### 5.3 Reload Verification Protocol
The final cell of each notebook must execute a verification round-trip:

```python
import joblib
import json
import numpy as np

# 1. Reload saved pipeline from disk
loaded_pipeline = joblib.load("storage/models/churn-prediction/pipeline.joblib")

# 2. Score sample records
sample_input = [...] # Test batch
preds = loaded_pipeline.predict(sample_input)
probs = loaded_pipeline.predict_proba(sample_input)[:, 1]

# 3. Assert predictions match in-memory model predictions exactly
np.testing.assert_allclose(probs, expected_probs, rtol=1e-5)
print("Pipeline serialization verification passed: Reloaded model reproduces predictions.")
```

---

## 6. Future Python ML Service Input/Output HTTP Contract

When the Python ML service is implemented in a subsequent phase, it will expose standard REST endpoints implementing this contract:

### 6.1 `POST /predict/churn`
**Request Payload:**
```json
{
  "customers": [
    {
      "customerID": "7590-VHVEG",
      "gender": "Female",
      "SeniorCitizen": 0,
      "Partner": "Yes",
      "Dependents": "No",
      "tenure": 1,
      "PhoneService": "No",
      "MultipleLines": "No phone service",
      "InternetService": "DSL",
      "OnlineSecurity": "No",
      "OnlineBackup": "Yes",
      "DeviceProtection": "No",
      "TechSupport": "No",
      "StreamingTV": "No",
      "StreamingMovies": "No",
      "Contract": "Month-to-month",
      "PaperlessBilling": "Yes",
      "PaymentMethod": "Electronic check",
      "MonthlyCharges": 29.85,
      "TotalCharges": 29.85
    }
  ]
}
```

**Response Payload:**
```json
{
  "model_version": "1.0.0",
  "predictions": [
    {
      "customer_id": "7590-VHVEG",
      "churn_probability": 0.642,
      "prediction": 1,
      "risk_band": "High Risk",
      "top_contributing_factors": [
        { "feature": "Contract", "value": "Month-to-month", "impact": "+0.28" },
        { "feature": "tenure", "value": 1, "impact": "+0.19" }
      ]
    }
  ]
}
```

---

## 7. Pending Decisions for Actual Dataset Inspection

The following decisions are deliberately deferred until the student opens and inspects the raw dataset files:

1. **Retail Time Window:** Confirmation of exact date bounds in UCI Retail (commonly Dec 1, 2010 to Dec 9, 2011) and determination of reference snapshot date for Recency calculation.
2. **Telco Categorical Cardinality:** Selection between one-hot encoding vs. target encoding based on observed category counts and column interactions.
3. **Outlier Boundaries:** Decision on whether extreme bulk purchasers in Retail (e.g. wholesale buyers) should be segmented into a separate "B2B Wholesale" cohort prior to consumer K-Means clustering.
4. **Imputation Policy for Nulls:** Whether median or iterative imputation performs better for missing values if additional raw columns contain anomalies.
