-- CreateTable
CREATE TABLE "segmentation_clusters" (
    "id" TEXT NOT NULL,
    "cluster_number" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "segmentation_clusters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "segmentation_runs" (
    "id" TEXT NOT NULL,
    "model_name" TEXT NOT NULL,
    "input_type" TEXT NOT NULL,
    "source_filename" TEXT,
    "snapshot_date" DATE,
    "rows_read" INTEGER NOT NULL,
    "customers_scored" INTEGER NOT NULL,
    "customers_skipped" INTEGER NOT NULL,
    "skipped" JSONB NOT NULL,
    "skipped_truncated" BOOLEAN NOT NULL DEFAULT false,
    "warnings" JSONB NOT NULL,
    "cleaning" JSONB,
    "cluster_counts" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "segmentation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_segments" (
    "id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "customer_id" TEXT,
    "cluster_number" INTEGER NOT NULL,
    "cluster_label" TEXT NOT NULL,
    "recency_days" DOUBLE PRECISION NOT NULL,
    "frequency" DOUBLE PRECISION NOT NULL,
    "monetary" DOUBLE PRECISION NOT NULL,
    "tenure_days" DOUBLE PRECISION NOT NULL,
    "country" TEXT,

    CONSTRAINT "customer_segments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "segmentation_clusters_cluster_number_key" ON "segmentation_clusters"("cluster_number");

-- CreateIndex
CREATE INDEX "segmentation_runs_created_at_idx" ON "segmentation_runs"("created_at");

-- CreateIndex
CREATE INDEX "customer_segments_run_id_cluster_number_idx" ON "customer_segments"("run_id", "cluster_number");

-- CreateIndex
CREATE INDEX "customer_segments_customer_id_idx" ON "customer_segments"("customer_id");

-- AddForeignKey
ALTER TABLE "customer_segments" ADD CONSTRAINT "customer_segments_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "segmentation_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
