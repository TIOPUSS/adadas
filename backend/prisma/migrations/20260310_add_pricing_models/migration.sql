-- CreateTable
CREATE TABLE IF NOT EXISTS "pricing_rules" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Padrão',
    "type" TEXT NOT NULL DEFAULT 'blend',
    "fixedFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "laborCost" DOUBLE PRECISION NOT NULL DEFAULT 45,
    "minimumPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cmvPercent" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "adjustmentPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "adjustmentFixed" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "pricing_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "pricing_tiers" (
    "id" TEXT NOT NULL,
    "pricingRuleId" TEXT NOT NULL,
    "costFrom" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costTo" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "factor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "pricing_tiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "pricing_products" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fcCode" TEXT,
    "name" TEXT NOT NULL,
    "costPerGram" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT 'g',
    "category" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "pricing_products_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "pricing_rules_tenantId_idx" ON "pricing_rules"("tenantId");
CREATE INDEX IF NOT EXISTS "pricing_tiers_pricingRuleId_idx" ON "pricing_tiers"("pricingRuleId");
CREATE INDEX IF NOT EXISTS "pricing_products_tenantId_idx" ON "pricing_products"("tenantId");
CREATE INDEX IF NOT EXISTS "pricing_products_tenantId_name_idx" ON "pricing_products"("tenantId", "name");
CREATE UNIQUE INDEX IF NOT EXISTS "pricing_products_tenantId_fcCode_key" ON "pricing_products"("tenantId", "fcCode");

-- AddForeignKey
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pricing_tiers" ADD CONSTRAINT "pricing_tiers_pricingRuleId_fkey" FOREIGN KEY ("pricingRuleId") REFERENCES "pricing_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pricing_products" ADD CONSTRAINT "pricing_products_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
