BEGIN;

-- AlterTable
ALTER TABLE "dorapocket"."Tool" ADD COLUMN     "icon" TEXT,
ADD COLUMN     "placement" TEXT NOT NULL DEFAULT 'standard',
ADD COLUMN     "resourceType" TEXT NOT NULL DEFAULT 'other';

-- AlterTable
ALTER TABLE "dorapocket"."PocketItem" ADD COLUMN     "customDescription" TEXT,
ADD COLUMN     "customIcon" TEXT,
ADD COLUMN     "customName" TEXT,
ADD COLUMN     "folderId" TEXT,
ADD COLUMN     "originalLogo" JSONB,
ADD COLUMN     "originalUrl" TEXT,
ADD COLUMN     "personalNote" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "personalRating" INTEGER,
ADD COLUMN     "privateToolId" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "usageStatus" TEXT NOT NULL DEFAULT 'want',
ALTER COLUMN "toolId" DROP NOT NULL,
ALTER COLUMN "lastUsedAt" DROP NOT NULL,
ALTER COLUMN "lastUsedAt" DROP DEFAULT;

-- CreateTable
CREATE TABLE "dorapocket"."PocketFolder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PocketFolder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dorapocket"."PrivateTool" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "urlKey" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT 'other',
    "resourceType" TEXT NOT NULL DEFAULT 'other',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "icon" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrivateTool_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PocketFolder_userId_id_key" ON "dorapocket"."PocketFolder"("userId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PocketFolder_userId_name_key" ON "dorapocket"."PocketFolder"("userId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "PrivateTool_userId_id_key" ON "dorapocket"."PrivateTool"("userId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PrivateTool_userId_urlKey_key" ON "dorapocket"."PrivateTool"("userId", "urlKey");

-- CreateIndex
CREATE INDEX "PocketItem_userId_folderId_idx" ON "dorapocket"."PocketItem"("userId", "folderId");

-- CreateIndex
CREATE UNIQUE INDEX "PocketItem_userId_privateToolId_key" ON "dorapocket"."PocketItem"("userId", "privateToolId");

-- AddForeignKey
ALTER TABLE "dorapocket"."PocketFolder" ADD CONSTRAINT "PocketFolder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "dorapocket"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dorapocket"."PrivateTool" ADD CONSTRAINT "PrivateTool_userId_fkey" FOREIGN KEY ("userId") REFERENCES "dorapocket"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dorapocket"."PocketItem" ADD CONSTRAINT "PocketItem_userId_privateToolId_fkey" FOREIGN KEY ("userId", "privateToolId") REFERENCES "dorapocket"."PrivateTool"("userId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "dorapocket"."PocketItem" ADD CONSTRAINT "PocketItem_userId_folderId_fkey" FOREIGN KEY ("userId", "folderId") REFERENCES "dorapocket"."PocketFolder"("userId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;
-- Legacy categories stay readable while the catalogue is updated separately.
ALTER TABLE dorapocket."Tool"
  DROP CONSTRAINT "Tool_category_check",
  ADD CONSTRAINT "Tool_category_check" CHECK ("category" IN ('ai_assistant','search','developer','ai','development','design','image','media','office','writing','research','productivity','system','learning','lifestyle','other')),
  ADD CONSTRAINT "Tool_placement_check" CHECK ("placement" IN ('standard','inspiration_only')),
  ADD CONSTRAINT "Tool_resourceType_check" CHECK ("resourceType" IN ('website','software','github','skill','mcp','library','documentation','marketplace','inspiration','other'));

ALTER TABLE dorapocket."PocketItem"
  ADD CONSTRAINT "PocketItem_source_check" CHECK (num_nonnulls("toolId", "privateToolId") = 1),
  ADD CONSTRAINT "PocketItem_usageStatus_check" CHECK ("usageStatus" IN ('want','using')),
  ADD CONSTRAINT "PocketItem_personalRating_check" CHECK ("personalRating" BETWEEN 1 AND 5);

ALTER TABLE dorapocket."PrivateTool" ENABLE ROW LEVEL SECURITY;
ALTER TABLE dorapocket."PocketFolder" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dorapocket."PrivateTool", dorapocket."PocketFolder" FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON dorapocket."PrivateTool", dorapocket."PocketFolder" TO dorapocket_app;
CREATE POLICY runtime_crud ON dorapocket."PrivateTool" FOR ALL TO dorapocket_app USING (true) WITH CHECK (true);
CREATE POLICY runtime_crud ON dorapocket."PocketFolder" FOR ALL TO dorapocket_app USING (true) WITH CHECK (true);

COMMIT;
