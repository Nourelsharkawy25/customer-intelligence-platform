# Data Sources — Customer Intelligence Platform

> All statistics in this document are derived from real dataset inspection.
> Run `python notebooks/data/inspect_datasets.py` to reproduce.

---

## Dataset A — UCI Online Retail

| Field | Value |
|---|---|
| **Name** | Online Retail |
| **File** | `notebooks/data/online_retail.xlsx` |
| **Source** | [UCI Machine Learning Repository](https://archive.ics.uci.edu/dataset/352/online+retail) |
| **License** | Creative Commons Attribution 4.0 International (CC BY 4.0) |
| **Download** | `python notebooks/data/download_datasets.py` |
| **Pipeline** | Retail Customer Segmentation (K-Means RFM) |

### Raw Shape
- **541,909 rows × 8 columns**
- Date range: **2010-12-01 → 2011-12-09** (13 months, UK online retailer)

### Column Dictionary

| Column | Type | Nulls | Description |
|---|---|---|---|
| `InvoiceNo` | object | 0 | Invoice identifier. Prefix `C` = cancellation. |
| `StockCode` | object | 0 | Product/item identifier. |
| `Description` | object | 1,454 | Product description text. |
| `Quantity` | int64 | 0 | Units purchased per line. Negative = returns. |
| `InvoiceDate` | datetime | 0 | Transaction timestamp. |
| `UnitPrice` | float64 | 0 | Price per unit in GBP (£). |
| `CustomerID` | str | **135,080** | Unique customer identifier. 24.9% missing. |
| `Country` | str | 0 | Customer's country. |

### Data Quality Findings (Verified)

| Issue | Count | % of total | Handling Rule |
|---|---|---|---|
| Missing `CustomerID` | 135,080 | 24.9% | **Drop** — cannot attribute to customer |
| Cancelled invoices (`C` prefix) | 9,288 | 1.7% | **Drop** — not a forward purchase |
| Negative `Quantity` | 10,624 | — | **Drop** — returns/adjustments |
| `UnitPrice` ≤ 0 | 2,517 | — | **Drop** — free samples / data errors |

### Clean Dataset (After Filtering)
- **397,884 rows** remaining
- **4,338 unique customers** (RFM cohort)
- **18,532 unique invoices**
- **37 countries** (UK dominant: 354,321 rows / 89%)

### RFM Feature Engineering Rules

| Feature | Formula | Notes |
|---|---|---|
| `recency_days` | `reference_date − max(InvoiceDate)` per customer | `reference_date = 2011-12-10` (max date + 1 day) |
| `frequency` | `COUNT(DISTINCT InvoiceNo)` per customer | Unique orders, not line items |
| `monetary_total` | `SUM(Quantity × UnitPrice)` per customer | Total spend in GBP |

**Pre-modelling transformations required:** Financial features (`monetary_total`, `recency_days`) are right-skewed. Apply `np.log1p()` before clustering.

---

## Dataset B — IBM Telco Customer Churn

| Field | Value |
|---|---|
| **Name** | Telco Customer Churn |
| **File** | `notebooks/data/telco_churn.csv` |
| **Source** | [IBM Community Sample Data](https://community.ibm.com/community/user/businessanalytics/blogs/steven-macko/2019/07/08/telco-customer-churn-1113) |
| **License** | IBM Community Permissive / Educational Use |
| **Download** | `python notebooks/data/download_datasets.py` |
| **Pipeline** | Churn Prediction (Logistic Regression, Random Forest) |

### Raw Shape
- **7,043 rows × 21 columns**
- No date column — cross-sectional snapshot

### Column Dictionary

| Column | Type | Category | Description |
|---|---|---|---|
| `customerID` | str | Identifier | Arbitrary ID — **drop before modelling** |
| `gender` | str | Demographics | `Male` / `Female` |
| `SeniorCitizen` | int64 | Demographics | `0` / `1` (already numeric) |
| `Partner` | str | Demographics | `Yes` / `No` |
| `Dependents` | str | Demographics | `Yes` / `No` |
| `tenure` | int64 | Account | Months as customer |
| `PhoneService` | str | Services | `Yes` / `No` |
| `MultipleLines` | str | Services | `Yes` / `No` / `No phone service` |
| `InternetService` | str | Services | `DSL` / `Fiber optic` / `No` |
| `OnlineSecurity` | str | Services | `Yes` / `No` / `No internet service` |
| `OnlineBackup` | str | Services | `Yes` / `No` / `No internet service` |
| `DeviceProtection` | str | Services | `Yes` / `No` / `No internet service` |
| `TechSupport` | str | Services | `Yes` / `No` / `No internet service` |
| `StreamingTV` | str | Services | `Yes` / `No` / `No internet service` |
| `StreamingMovies` | str | Services | `Yes` / `No` / `No internet service` |
| `Contract` | str | Account | `Month-to-month` / `One year` / `Two year` |
| `PaperlessBilling` | str | Account | `Yes` / `No` |
| `PaymentMethod` | str | Account | 4 payment types |
| `MonthlyCharges` | float64 | Charges | Monthly bill amount |
| `TotalCharges` | **str** | Charges | Total charges — **requires numeric coercion** |
| `Churn` | str | **Target** | `Yes` / `No` → encode as `1` / `0` |

### Data Quality Findings (Verified)

| Issue | Count | Handling Rule |
|---|---|---|
| No missing values | 0 | No imputation needed |
| Duplicate `customerID` | 0 | Dataset is clean |
| `TotalCharges` as string | 11 rows | Coerce to float; where `tenure==0`, impute `TotalCharges = 0.0` |

### Target Distribution (Verified)

| Class | Count | Percentage |
|---|---|---|
| No churn (`0`) | 5,174 | 73.5% |
| Churn (`1`) | 1,869 | **26.5%** |

Class imbalance is moderate (~3:1). Use `class_weight='balanced'` in classifiers and evaluate with PR-AUC / F1, not just accuracy.

### Leakage Prevention Rules

1. `customerID` — drop (identifier only)
2. `TotalCharges` — keep but coerce; is a function of `tenure × MonthlyCharges` so high collinearity expected
3. `train_test_split(..., test_size=0.20, stratify=y, random_state=42)` **before** any fitting, scaling, or encoding
4. Fit all transformers on train partition only; use `.transform()` on test

---

## Dataset Independence Note

These two datasets are **completely independent** and share no common customer identifier. The UCI Online Retail `CustomerID` is a UK retailer internal ID with no mapping to IBM Telco `customerID`. They must be processed through separate pipelines and must not be joined.

---

## Reproducibility

```bash
# Activate environment
source .venv/bin/activate

# Download datasets (idempotent — skips if already present)
python notebooks/data/download_datasets.py

# Inspect and verify data quality
python notebooks/data/inspect_datasets.py
```
