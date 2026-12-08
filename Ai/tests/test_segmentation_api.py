import io
import os
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.segmentation import loader

DATA_DIR = Path(__file__).resolve().parent / "fixtures"
CSV = {"Content-Type": "text/csv"}


@pytest.fixture(scope="module")
def client():
    loader.reset_service()
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="module")
def sample():
    return pd.read_csv(DATA_DIR / "segments_sample.csv")


def post_csv(client, text_or_bytes, query=""):
    content = text_or_bytes.encode() if isinstance(text_or_bytes, str) else text_or_bytes
    return client.post(f"/segmentation/predict/csv{query}", content=content, headers=CSV)


TRANSACTIONS = """InvoiceNo,StockCode,Description,Quantity,InvoiceDate,UnitPrice,CustomerID,Country
A1,111,WIDGET,2,2011-01-10 10:00:00,5.0,1001.0,United Kingdom
A1,222,GADGET,1,2011-01-10 10:00:00,10.0,1001.0,United Kingdom
A2,111,WIDGET,3,2011-02-20 09:00:00,4.0,1001.0,United Kingdom
A2,111,WIDGET,3,2011-02-20 09:00:00,4.0,1001.0,United Kingdom
C3,111,WIDGET,-1,2011-02-21 09:00:00,4.0,1001.0,United Kingdom
A4,POST,POSTAGE,1,2011-02-22 09:00:00,15.0,1001.0,United Kingdom
B1,333,BIG THING,1,2011-03-01 12:30:00,100.0,1002.0,France
B1,444,DISCOUNT,1,2011-03-01 12:30:00,5.0,1002.0,France
X1,555,NO CUSTOMER,1,2011-03-02 12:30:00,9.0,,France
F1,666,FREE ITEM,1,2011-03-03 12:30:00,0.0,1002.0,France
L1,777,LATE ORDER,4,2011-05-01 08:00:00,25.0,1003.0,Spain
"""


def test_model_info(client):
    response = client.get("/segmentation/model-info")
    assert response.status_code == 200
    body = response.json()
    assert body["features"] == ["RecencyDays", "Frequency", "Monetary", "CustomerTenureDays"]
    assert body["n_clusters"] == 3
    assert [c["label"] for c in body["clusters"]] == [
        "Lapsed one-time buyers",
        "Loyal high-value",
        "New recent customers",
    ]
    assert body["observation_cutoff"] == "2011-09-01"


def test_feature_csv_reproduces_training_clusters(client, sample):
    csv_text = sample.drop(columns=["KMeans_Cluster"]).to_csv(index=False)
    response = post_csv(client, csv_text)
    assert response.status_code == 200
    body = response.json()
    assert body["input_type"] == "customer_features"
    assert body["customers_scored"] == len(sample) and body["customers_skipped"] == 0
    predicted = pd.DataFrame(body["predictions"])
    merged = predicted.merge(sample, left_on=predicted["customer_id"].astype(int), right_on="CustomerID")
    assert (merged["cluster"] == merged["KMeans_Cluster"]).all()
    assert sum(item["customers"] for item in body["cluster_counts"]) == len(sample)


def test_extra_columns_are_ignored_and_float_ids_are_cleaned(client):
    text = "CustomerID,RecencyDays,Frequency,Monetary,CustomerTenureDays,KMeans_Cluster\n12346.0,225,1,77183.6,225,9\n"
    body = post_csv(client, text).json()
    assert body["predictions"][0]["customer_id"] == "12346"


def test_records_endpoint_skips_bad_rows_with_reasons(client):
    good = {"CustomerID": "a", "RecencyDays": 10, "Frequency": 5, "Monetary": 2000.0, "CustomerTenureDays": 200}
    records = [
        good,
        {**good, "CustomerID": "neg", "Monetary": -5},
        {**good, "CustomerID": "zero", "Frequency": 0},
        {**good, "CustomerID": "nan", "RecencyDays": None},
        {**good, "CustomerID": "text", "RecencyDays": "abc"},
        {**good},  # duplicate CustomerID "a"
        {**good, "CustomerID": "b", "CustomerTenureDays": 0},
    ]
    response = client.post("/segmentation/predict/records", json={"records": records})
    assert response.status_code == 200
    body = response.json()
    assert body["customers_scored"] == 2
    assert {item["customer_id"] for item in body["predictions"]} == {"a", "b"}
    reasons = {item["customer_id"]: item["reason"] for item in body["skipped"]}
    assert "Monetary must be >= 0" in reasons["neg"]
    assert "Frequency must be >= 1" in reasons["zero"]
    assert "RecencyDays is missing" in reasons["nan"]
    assert "RecencyDays is missing" in reasons["text"]
    assert "Duplicate CustomerID" in reasons["a"]
    assert any("tenure" in warning.lower() for warning in body["warnings"])
    assert body["predictions"][0]["cluster_label"]


def test_records_validation_errors(client):
    assert client.post("/segmentation/predict/records", json={}).status_code == 422
    assert client.post("/segmentation/predict/records", json={"records": []}).status_code == 422
    all_bad = {"records": [{"RecencyDays": -1, "Frequency": 1, "Monetary": 1, "CustomerTenureDays": 1}]}
    response = client.post("/segmentation/predict/records", json=all_bad)
    assert response.status_code == 422
    assert "No valid customer rows" in response.json()["detail"]["message"]


def test_wrong_columns_explains_both_formats(client):
    response = post_csv(client, "Name,Age\nx,1\n")
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert {e["field"] for e in detail["errors"]} == {"transaction file", "customer feature file"}


def test_missing_one_feature_column(client):
    response = post_csv(client, "CustomerID,RecencyDays,Frequency,Monetary\n1,1,1,1\n")
    assert response.status_code == 422


def test_empty_body_and_bad_snapshot(client, sample):
    assert post_csv(client, "").status_code == 422
    assert post_csv(client, TRANSACTIONS, "?snapshot_date=01/04/2011").status_code == 422
    feature_csv = sample.drop(columns=["KMeans_Cluster"]).to_csv(index=False)
    assert post_csv(client, feature_csv, "?snapshot_date=2011-09-01").status_code == 422


def test_transactions_follow_notebook_rules(client):
    response = post_csv(client, TRANSACTIONS, "?snapshot_date=2011-04-01")
    assert response.status_code == 200
    body = response.json()
    assert body["input_type"] == "transactions"
    assert body["snapshot_date"] == "2011-04-01"
    cleaning = body["cleaning"]
    assert cleaning["duplicate_rows_removed"] == 1
    assert cleaning["missing_customer_id_removed"] == 1
    assert cleaning["cancellations_removed"] == 1
    assert cleaning["non_positive_price_removed"] == 1
    assert cleaning["non_product_codes_removed"] == 1
    assert cleaning["orders_on_or_after_snapshot_ignored"] == 1
    customers = {p["customer_id"]: p for p in body["predictions"]}
    assert set(customers) == {"1001", "1002"}  # 1003 ordered after the snapshot
    assert (customers["1001"]["frequency"], customers["1001"]["monetary"]) == (2, 32.0)
    assert (customers["1001"]["recency_days"], customers["1001"]["tenure_days"]) == (39, 80)
    # The DISCOUNT line is not merchandise: it must not add to the order value.
    assert (customers["1002"]["frequency"], customers["1002"]["monetary"]) == (1, 100.0)
    assert (customers["1002"]["recency_days"], customers["1002"]["tenure_days"]) == (30, 30)
    assert customers["1002"]["country"] == "France"


def test_default_snapshot_is_day_after_latest_invoice(client):
    body = post_csv(client, TRANSACTIONS).json()
    assert body["snapshot_date"] == "2011-05-02"
    assert {p["customer_id"] for p in body["predictions"]} == {"1001", "1002", "1003"}


def test_snapshot_before_all_orders_is_rejected(client):
    assert post_csv(client, TRANSACTIONS, "?snapshot_date=2010-01-01").status_code == 422


@pytest.mark.skipif(
    not os.environ.get("ONLINE_RETAIL_FILE"),
    reason="Set ONLINE_RETAIL_FILE to the raw Online Retail .csv/.xlsx to run the golden test",
)
def test_golden_raw_retail_file_reproduces_training_segments(client, sample):
    path = Path(os.environ["ONLINE_RETAIL_FILE"])
    if path.suffix.lower() == ".xlsx":
        pytest.importorskip("openpyxl")
        buffer = io.StringIO()
        pd.read_excel(path).to_csv(buffer, index=False)
        content = buffer.getvalue().encode()
    else:
        content = path.read_bytes()
    body = post_csv(client, content, "?snapshot_date=2011-09-01").json()
    assert body["customers_scored"] == 3314
    predicted = pd.DataFrame(body["predictions"])
    merged = sample.merge(predicted, left_on=sample["CustomerID"].astype(str), right_on="customer_id")
    assert len(merged) == len(sample)
    assert (merged["cluster"] == merged["KMeans_Cluster"]).all()
    for ours, theirs in (
        ("recency_days", "RecencyDays"),
        ("frequency", "Frequency"),
        ("tenure_days", "CustomerTenureDays"),
    ):
        assert (merged[ours] == merged[theirs]).all()
    assert ((merged["monetary"] - merged["Monetary"]).abs() < 1e-6).all()


def test_missing_segmentation_artifacts_do_not_affect_churn(client, monkeypatch, tmp_path):
    monkeypatch.setattr(loader, "SEGMENTATION_DIR", tmp_path)
    loader.reset_service()
    try:
        assert client.get("/segmentation/model-info").status_code == 503
        assert client.get("/health").json() == {"status": "healthy", "model_loaded": True}
        assert client.get("/model-info").status_code == 200
    finally:
        monkeypatch.undo()
        loader.reset_service()
