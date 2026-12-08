/** Maximum accepted CSV upload size (matches the AI service limit of 100 MB). */
export const SEGMENTATION_MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

/** Timeouts for calls to the AI service (large CSV files need far more than the churn 8 s). */
export const SEGMENTATION_MODEL_INFO_TIMEOUT_MS = 30_000;
export const SEGMENTATION_PREDICT_TIMEOUT_MS = 120_000;

/** Rows per createMany call (9 columns x 2000 rows stays well below PostgreSQL's 32,767 parameter limit). */
export const SEGMENTATION_INSERT_CHUNK_SIZE = 2000;

/** Upper bound for the save transaction (interactive Prisma transactions default to 5 s). */
export const SEGMENTATION_TRANSACTION_TIMEOUT_MS = 120_000;
