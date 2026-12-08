import json
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
import sklearn
from sklearn.cluster import KMeans
from sklearn.pipeline import Pipeline


BASE_DIR = Path(__file__).resolve().parent.parent.parent
SEGMENTATION_DIR = BASE_DIR / "deployment" / "segmentation"

PIPELINE_FILE = "customer_segmentation_pipeline.joblib"
SCHEMA_FILE = "feature_schema.json"
METADATA_FILE = "model_metadata.json"
PROFILES_FILE = "cluster_business_profiles.csv"
LABELS_FILE = "cluster_labels.json"


class SegmentationLoadError(RuntimeError):
    pass


@dataclass(frozen=True)
class SegmentationArtifacts:
    pipeline: Pipeline
    features: list[str]
    metadata: dict[str, Any]
    clusters: list[dict[str, Any]]


def _read_json(path: Path) -> Any:
    try:
        with path.open("r", encoding="utf-8") as file:
            return json.load(file)
    except (OSError, json.JSONDecodeError) as exc:
        raise SegmentationLoadError(f"Could not read segmentation artifact {path.name}") from exc


def load_segmentation(directory: Path | None = None) -> SegmentationArtifacts:
    directory = directory or SEGMENTATION_DIR
    metadata = _read_json(directory / METADATA_FILE)
    schema = _read_json(directory / SCHEMA_FILE)
    labels = _read_json(directory / LABELS_FILE)

    features = schema.get("feature_order")
    if (
        not isinstance(features, list)
        or not features
        or features != metadata.get("features")
        or schema.get("number_of_features") != len(features)
    ):
        raise SegmentationLoadError("Segmentation feature schema and metadata do not match")

    trained_with = metadata.get("software", {}).get("sklearn_version")
    if trained_with != sklearn.__version__:
        raise SegmentationLoadError(
            f"Segmentation pipeline was exported with scikit-learn {trained_with} "
            f"but this service runs {sklearn.__version__}"
        )

    try:
        pipeline = joblib.load(directory / PIPELINE_FILE)
    except Exception as exc:
        raise SegmentationLoadError("Could not load the segmentation pipeline") from exc

    if not hasattr(pipeline, "predict") or not isinstance(getattr(pipeline, "named_steps", {}).get("model"), KMeans):
        raise SegmentationLoadError("Loaded segmentation pipeline is not the exported K-Means pipeline")
    if list(getattr(pipeline, "feature_names_in_", [])) != features:
        raise SegmentationLoadError("Segmentation pipeline feature names do not match the schema")

    n_clusters = int(pipeline.named_steps["model"].n_clusters)
    if set(labels) != {str(i) for i in range(n_clusters)}:
        raise SegmentationLoadError("Cluster labels do not match the number of clusters in the model")

    try:
        profiles = pd.read_csv(directory / PROFILES_FILE)
    except OSError as exc:
        raise SegmentationLoadError("Could not read cluster business profiles") from exc
    if "KMeans_Cluster" not in profiles.columns or set(profiles["KMeans_Cluster"]) != set(range(n_clusters)):
        raise SegmentationLoadError("Cluster business profiles do not match the model")

    clusters = []
    for row in profiles.sort_values("KMeans_Cluster").to_dict(orient="records"):
        cluster_id = int(row["KMeans_Cluster"])
        clusters.append(
            {
                "cluster": cluster_id,
                "label": labels[str(cluster_id)]["label"],
                "description": labels[str(cluster_id)]["description"],
                "customers": int(row["Customers"]),
                "median_recency_days": float(row["Recency"]),
                "median_frequency": float(row["Frequency"]),
                "median_monetary": float(row["Monetary"]),
                "median_average_order_value": float(row["AverageOrderValue"]),
                "median_product_diversity": float(row["ProductDiversity"]),
            }
        )

    return SegmentationArtifacts(pipeline=pipeline, features=features, metadata=metadata, clusters=clusters)


_lock = threading.Lock()
_service: Any = None


def get_service() -> Any:
    """Return the shared SegmentationService, loading artifacts on first use."""
    global _service
    if _service is None:
        with _lock:
            if _service is None:
                from app.segmentation.service import SegmentationService

                _service = SegmentationService(load_segmentation())
    return _service


def reset_service() -> None:
    """Drop the cached service (used by tests)."""
    global _service
    _service = None
