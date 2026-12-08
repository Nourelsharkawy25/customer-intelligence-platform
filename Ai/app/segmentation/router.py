import logging
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request
from starlette.concurrency import run_in_threadpool

from app.segmentation.features import FeatureError
from app.segmentation.loader import SegmentationLoadError, get_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/segmentation", tags=["segmentation"])

MAX_UPLOAD_BYTES = 100 * 1024 * 1024
MAX_RECORDS = 50_000


def _service():
    try:
        return get_service()
    except SegmentationLoadError as exc:
        logger.error("Segmentation model is unavailable: %s", exc)
        raise HTTPException(status_code=503, detail="Segmentation model is unavailable") from exc


def _unprocessable(exc: FeatureError) -> HTTPException:
    return HTTPException(status_code=422, detail={"message": exc.message, "errors": exc.errors})


@router.get("/model-info")
def segmentation_model_info():
    return _service().model_info()


@router.post("/predict/records")
def segmentation_predict_records(payload: dict[str, Any]):
    service = _service()
    if "records" not in payload:
        raise HTTPException(status_code=422, detail="Request body must contain a 'records' field")
    records = payload["records"]
    if not isinstance(records, list):
        raise HTTPException(status_code=422, detail="'records' must be a JSON array")
    if not records:
        raise HTTPException(status_code=422, detail="Request must contain at least one customer record")
    if len(records) > MAX_RECORDS:
        raise HTTPException(status_code=413, detail=f"At most {MAX_RECORDS} records are accepted per request")
    for index, record in enumerate(records):
        if not isinstance(record, dict):
            raise HTTPException(status_code=422, detail=f"Record {index} must be a JSON object")

    import pandas as pd

    try:
        return service.predict_feature_table(pd.DataFrame(records), input_type="records")
    except FeatureError as exc:
        raise _unprocessable(exc) from exc


@router.post("/predict/csv")
async def segmentation_predict_csv(
    request: Request,
    snapshot_date: str | None = Query(
        default=None,
        description="YYYY-MM-DD. Transaction files only. Defaults to the day after the latest InvoiceDate.",
    ),
):
    """Score a CSV sent as the raw request body (Content-Type: text/csv).

    The file is either raw transactions (Online Retail columns) or a customer table that
    already has RecencyDays, Frequency, Monetary and CustomerTenureDays.
    """
    service = _service()
    content = await request.body()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File is too large (limit 100 MB)")
    try:
        return await run_in_threadpool(service.predict_csv, content, snapshot_date)
    except FeatureError as exc:
        raise _unprocessable(exc) from exc
