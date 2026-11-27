-- AlterTable
ALTER TABLE "datasets" ADD COLUMN     "column_count" INTEGER,
ADD COLUMN     "duplicate_rows" INTEGER,
ADD COLUMN     "file_path" TEXT,
ADD COLUMN     "missing_values" INTEGER,
ADD COLUMN     "row_count" INTEGER,
ADD COLUMN     "schema_compatible" BOOLEAN;
