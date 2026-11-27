-- CreateTable
CREATE TABLE "prediction_runs" (
    "id" TEXT NOT NULL,
    "model_version" TEXT NOT NULL,
    "input_record" JSONB NOT NULL,
    "prediction" INTEGER NOT NULL,
    "prediction_label" TEXT NOT NULL,
    "churn_probability" DOUBLE PRECISION NOT NULL,
    "retention_probability" DOUBLE PRECISION NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prediction_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "prediction_runs_created_at_idx" ON "prediction_runs"("created_at");

-- CreateIndex
CREATE INDEX "prediction_runs_model_version_idx" ON "prediction_runs"("model_version");
