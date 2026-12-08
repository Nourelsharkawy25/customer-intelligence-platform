import io
import re
from typing import Any

import pandas as pd

from app.segmentation.features import (
    TRANSACTION_COLUMNS,
    FeatureError,
    build_features_from_transactions,
    validate_customer_features,
)
from app.segmentation.loader import SegmentationArtifacts

MAX_SKIPPED_REPORTED = 100
SNAPSHOT_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def parse_snapshot_date(value: str | None) -> pd.Timestamp | None:
    if value is None or value == "":
        return None
    if not SNAPSHOT_PATTERN.match(value):
        raise FeatureError("snapshot_date must use the format YYYY-MM-DD, for example 2011-09-01.")
    try:
        return pd.Timestamp(value)
    except ValueError as exc:
        raise FeatureError(f"snapshot_date is not a valid date: {value}") from exc


def read_csv_bytes(content: bytes) -> pd.DataFrame:
    if not content or not content.strip():
        raise FeatureError("The uploaded file is empty.")
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = content.decode("latin-1")
    header = text.split("\n", 1)[0]
    separator = ";" if header.count(";") > header.count(",") else ","
    try:
        # Everything is read as text; numbers and dates are converted explicitly (and safely) later.
        frame = pd.read_csv(io.StringIO(text), sep=separator, dtype=str)
    except (pd.errors.ParserError, pd.errors.EmptyDataError) as exc:
        raise FeatureError(f"The file could not be read as CSV: {exc}") from exc
    frame.columns = [str(column).strip() for column in frame.columns]
    return frame


class SegmentationService:
    def __init__(self, artifacts: SegmentationArtifacts):
        self.pipeline = artifacts.pipeline
        self.features = artifacts.features
        self.metadata = artifacts.metadata
        self.clusters = artifacts.clusters
        self.labels = {item["cluster"]: item["label"] for item in artifacts.clusters}

    def model_info(self) -> dict[str, Any]:
        model = self.metadata.get("model", {})
        return {
            "project_name": self.metadata.get("project_name"),
            "model_name": model.get("name"),
            "parameters": model.get("parameters"),
            "n_clusters": len(self.clusters),
            "features": self.features,
            "preprocessing": self.metadata.get("preprocessing"),
            "observation_cutoff": self.metadata.get("dataset", {}).get("observation_cutoff"),
            "training_customers": self.metadata.get("dataset", {}).get("number_of_customers"),
            "evaluation": self.metadata.get("evaluation"),
            "sklearn_version": self.metadata.get("software", {}).get("sklearn_version"),
            "clusters": self.clusters,
            "accepted_inputs": {
                "transactions": TRANSACTION_COLUMNS,
                "customer_features": ["CustomerID (optional)"] + self.features,
            },
        }

    def _predict(self, clean: pd.DataFrame) -> pd.DataFrame:
        scored = clean.copy()
        scored["Cluster"] = self.pipeline.predict(clean[self.features].astype(float)).astype(int)
        return scored

    def _build_response(
        self,
        scored: pd.DataFrame,
        input_type: str,
        rows_read: int,
        skipped: list[dict],
        warnings: list[str],
        snapshot_date: pd.Timestamp | None = None,
        cleaning: dict | None = None,
    ) -> dict[str, Any]:
        total = len(scored)
        counts = scored["Cluster"].value_counts()
        cluster_counts = [
            {
                "cluster": item["cluster"],
                "label": item["label"],
                "customers": int(counts.get(item["cluster"], 0)),
                "percentage": round(100 * int(counts.get(item["cluster"], 0)) / total, 2) if total else 0.0,
            }
            for item in self.clusters
        ]
        predictions = []
        for row in scored.itertuples(index=False):
            record = {
                "customer_id": row.CustomerID,
                "cluster": int(row.Cluster),
                "cluster_label": self.labels[int(row.Cluster)],
                "recency_days": float(row.RecencyDays),
                "frequency": float(row.Frequency),
                "monetary": float(row.Monetary),
                "tenure_days": float(row.CustomerTenureDays),
            }
            country = getattr(row, "Country", None)
            if country:
                record["country"] = country
            predictions.append(record)
        return {
            "model_name": self.metadata.get("model", {}).get("name"),
            "input_type": input_type,
            "snapshot_date": snapshot_date.date().isoformat() if snapshot_date is not None else None,
            "rows_read": int(rows_read),
            "customers_scored": int(total),
            "customers_skipped": len(skipped),
            "skipped": skipped[:MAX_SKIPPED_REPORTED],
            "skipped_truncated": len(skipped) > MAX_SKIPPED_REPORTED,
            "warnings": warnings,
            "cleaning": cleaning,
            "cluster_counts": cluster_counts,
            "predictions": predictions,
        }

    def predict_feature_table(self, table: pd.DataFrame, input_type: str = "customer_features") -> dict[str, Any]:
        clean, skipped, warnings = validate_customer_features(table, self.features)
        if clean.empty:
            raise FeatureError(
                "No valid customer rows to score.",
                [{"field": f"row {item['row']}", "message": item["reason"]} for item in skipped[:MAX_SKIPPED_REPORTED]],
            )
        return self._build_response(self._predict(clean), input_type, len(table), skipped, warnings)

    def predict_csv(self, content: bytes, snapshot_date: str | None = None) -> dict[str, Any]:
        table = read_csv_bytes(content)
        snapshot = parse_snapshot_date(snapshot_date)

        if all(column in table.columns for column in TRANSACTION_COLUMNS):
            features, info = build_features_from_transactions(table, snapshot)
            clean, skipped, warnings = validate_customer_features(features, self.features)
            if clean.empty:
                raise FeatureError("No valid customer rows to score after aggregation.")
            warnings.insert(0, f"Recency and tenure were measured at the snapshot date {info['snapshot_date'].date()}.")
            return self._build_response(
                self._predict(clean),
                "transactions",
                len(table),
                skipped,
                warnings,
                snapshot_date=info["snapshot_date"],
                cleaning=info["cleaning"],
            )

        if all(column in table.columns for column in self.features):
            if snapshot_date:
                raise FeatureError("snapshot_date only applies to transaction files; this file already contains the features.")
            return self.predict_feature_table(table)

        missing_features = [name for name in self.features if name not in table.columns]
        missing_transactions = [name for name in TRANSACTION_COLUMNS if name not in table.columns]
        raise FeatureError(
            "The file matches neither accepted format.",
            [
                {
                    "field": "transaction file",
                    "message": "missing columns: " + ", ".join(missing_transactions),
                },
                {
                    "field": "customer feature file",
                    "message": "missing columns: " + ", ".join(missing_features),
                },
            ],
        )
