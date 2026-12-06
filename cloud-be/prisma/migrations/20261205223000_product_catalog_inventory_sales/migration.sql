BEGIN;

CREATE TABLE "product_categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "image_url" TEXT,
    "category_id" UUID NOT NULL,
    "price" DECIMAL(14,2) NOT NULL,
    "stock_on_hand" INTEGER NOT NULL DEFAULT 0,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "price_revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id")
        REFERENCES "product_categories"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "product_price_history" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "previous_price" DECIMAL(14,2),
    "new_price" DECIMAL(14,2) NOT NULL,
    "actor_user_id" BIGINT,
    "actor_global_id" UUID,
    "actor_name" TEXT NOT NULL,
    "reason" TEXT,
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_price_history_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "product_price_history_product_id_fkey" FOREIGN KEY ("product_id")
        REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "product_price_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id")
        REFERENCES "app_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "product_inventory_movements" (
    "id" UUID NOT NULL,
    "cloud_sequence" BIGSERIAL NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity_delta" INTEGER NOT NULL,
    "movement_type" TEXT NOT NULL,
    "reference_id" UUID,
    "actor_user_id" BIGINT,
    "actor_global_id" UUID,
    "actor_name" TEXT NOT NULL,
    "note" TEXT,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_inventory_movements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "product_inventory_movements_nonzero_delta_check" CHECK ("quantity_delta" <> 0),
    CONSTRAINT "product_inventory_movements_type_check" CHECK ("movement_type" IN ('stock_in', 'adjustment', 'sale')),
    CONSTRAINT "product_inventory_movements_product_id_fkey" FOREIGN KEY ("product_id")
        REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "product_inventory_movements_actor_user_id_fkey" FOREIGN KEY ("actor_user_id")
        REFERENCES "app_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "cloud_product_sales" (
    "id" UUID NOT NULL,
    "installation_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "cashier_global_id" UUID,
    "cashier_name" TEXT NOT NULL,
    "total_amount" DECIMAL(14,2) NOT NULL,
    "note" TEXT,
    "source_created_at" TIMESTAMPTZ(6) NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cloud_product_sales_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cloud_product_sales_installation_id_fkey" FOREIGN KEY ("installation_id")
        REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "cloud_product_sales_event_id_fkey" FOREIGN KEY ("event_id")
        REFERENCES "cloud_sync_events"("event_id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "cloud_product_sale_items" (
    "id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "product_name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(14,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "cloud_product_sale_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cloud_product_sale_items_quantity_check" CHECK ("quantity" > 0),
    CONSTRAINT "cloud_product_sale_items_sale_id_fkey" FOREIGN KEY ("sale_id")
        REFERENCES "cloud_product_sales"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "cloud_product_sale_items_product_id_fkey" FOREIGN KEY ("product_id")
        REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "cloud_product_payments" (
    "id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "payment_type" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "cloud_product_payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cloud_product_payments_type_check" CHECK ("payment_type" IN ('tunai', 'qris')),
    CONSTRAINT "cloud_product_payments_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "cloud_product_payments_sale_id_fkey" FOREIGN KEY ("sale_id")
        REFERENCES "cloud_product_sales"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "product_categories_name_key" ON "product_categories"("name");
CREATE INDEX "products_category_available_idx" ON "products"("category_id", "is_available");
CREATE INDEX "product_price_history_product_changed_idx" ON "product_price_history"("product_id", "changed_at" DESC);
CREATE UNIQUE INDEX "product_inventory_movements_cloud_sequence_key" ON "product_inventory_movements"("cloud_sequence");
CREATE INDEX "product_inventory_movements_product_occurred_idx" ON "product_inventory_movements"("product_id", "occurred_at" DESC);
CREATE UNIQUE INDEX "cloud_product_sales_event_id_key" ON "cloud_product_sales"("event_id");
CREATE INDEX "cloud_product_sales_installation_created_idx" ON "cloud_product_sales"("installation_id", "source_created_at" DESC);
CREATE INDEX "cloud_product_sale_items_sale_id_idx" ON "cloud_product_sale_items"("sale_id");
CREATE INDEX "cloud_product_payments_sale_created_idx" ON "cloud_product_payments"("sale_id", "created_at");

COMMIT;
