BEGIN;

CREATE TABLE "local_product_categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "local_product_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "local_products" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "image_url" TEXT,
    "category_id" UUID NOT NULL,
    "price" DECIMAL(14,2) NOT NULL,
    "stock_on_hand" INTEGER NOT NULL DEFAULT 0,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "price_revision" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "local_products_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "local_products_category_id_fkey" FOREIGN KEY ("category_id")
        REFERENCES "local_product_categories"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "local_product_inventory_movements" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "cloud_sequence" BIGINT,
    "quantity_delta" INTEGER NOT NULL,
    "movement_type" TEXT NOT NULL,
    "reference_id" UUID,
    "actor_global_id" UUID,
    "actor_name" TEXT NOT NULL,
    "note" TEXT,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "local_product_inventory_movements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "local_product_inventory_movements_nonzero_delta_check" CHECK ("quantity_delta" <> 0),
    CONSTRAINT "local_product_inventory_movements_product_id_fkey" FOREIGN KEY ("product_id")
        REFERENCES "local_products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "local_product_sales" (
    "id" UUID NOT NULL,
    "cashier_global_id" UUID,
    "cashier_name" TEXT NOT NULL,
    "total_amount" DECIMAL(14,2) NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "local_product_sales_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "local_product_sale_items" (
    "id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "product_name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(14,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "local_product_sale_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "local_product_sale_items_quantity_check" CHECK ("quantity" > 0),
    CONSTRAINT "local_product_sale_items_sale_id_fkey" FOREIGN KEY ("sale_id")
        REFERENCES "local_product_sales"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "local_product_sale_items_product_id_fkey" FOREIGN KEY ("product_id")
        REFERENCES "local_products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "local_product_payments" (
    "id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "payment_type" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "local_product_payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "local_product_payments_type_check" CHECK ("payment_type" IN ('tunai', 'qris')),
    CONSTRAINT "local_product_payments_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "local_product_payments_sale_id_fkey" FOREIGN KEY ("sale_id")
        REFERENCES "local_product_sales"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "local_product_sync_state" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "cloud_sequence" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "local_product_sync_state_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "local_product_sync_state_id_check" CHECK ("id" = 1)
);

CREATE UNIQUE INDEX "local_product_inventory_movements_cloud_sequence_key" ON "local_product_inventory_movements"("cloud_sequence");
CREATE INDEX "local_products_category_available_idx" ON "local_products"("category_id", "is_available");
CREATE INDEX "local_product_inventory_movements_product_occurred_idx" ON "local_product_inventory_movements"("product_id", "occurred_at" DESC);
CREATE INDEX "local_product_sales_created_idx" ON "local_product_sales"("created_at" DESC);
CREATE INDEX "local_product_sale_items_sale_id_idx" ON "local_product_sale_items"("sale_id");
CREATE INDEX "local_product_payments_sale_created_idx" ON "local_product_payments"("sale_id", "created_at");

COMMIT;
