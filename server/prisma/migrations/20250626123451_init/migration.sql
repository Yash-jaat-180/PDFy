-- CreateTable
CREATE TABLE "VectorStore" (
    "id" TEXT NOT NULL,
    "Url" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "VectorStore_id_key" ON "VectorStore"("id");
