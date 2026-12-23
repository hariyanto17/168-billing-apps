import { randomUUID } from "crypto";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import type { LocalPrincipal } from "./authService";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ProductSaleError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
    this.name = "ProductSaleError";
  }
}

interface ProductSaleRequest {
  saleId: string;
  items: Array<{ productId: string; quantity: number }>;
  payments: Array<{ paymentType: "tunai" | "transfer"; amountCents: number }>;
  note?: string | null;
}

const parseRequest = (input: unknown): ProductSaleRequest => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ProductSaleError("INVALID_PRODUCT_SALE", "Product sale data is invalid.", 400);
  }
  const record = input as Record<string, unknown>;
  const saleId =
    record.saleId === undefined
      ? randomUUID()
      : typeof record.saleId === "string" && uuidPattern.test(record.saleId)
        ? record.saleId
        : null;
  if (!saleId) {
    throw new ProductSaleError("INVALID_PRODUCT_SALE", "Sale ID is invalid.", 400);
  }
  if (
    !Array.isArray(record.items) ||
    record.items.length < 1 ||
    record.items.length > 100
  ) {
    throw new ProductSaleError("INVALID_PRODUCT_SALE", "A sale needs between 1 and 100 products.", 400);
  }
  const quantities = new Map<string, number>();
  for (const entry of record.items) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new ProductSaleError("INVALID_PRODUCT_SALE", "A sale item is invalid.", 400);
    }
    const item = entry as Record<string, unknown>;
    if (
      typeof item.productId !== "string" ||
      !uuidPattern.test(item.productId) ||
      !Number.isSafeInteger(item.quantity) ||
      Number(item.quantity) <= 0 ||
      Number(item.quantity) > 1_000_000
    ) {
      throw new ProductSaleError("INVALID_PRODUCT_SALE", "A sale item is invalid.", 400);
    }
    quantities.set(
      item.productId,
      (quantities.get(item.productId) ?? 0) + Number(item.quantity)
    );
  }
  if (quantities.size > 100) {
    throw new ProductSaleError("INVALID_PRODUCT_SALE", "A sale has too many distinct products.", 400);
  }
  if (
    !Array.isArray(record.payments) ||
    record.payments.length !== 1
  ) {
    throw new ProductSaleError("INVALID_PRODUCT_PAYMENT", "A sale needs exactly one payment method.", 400);
  }
  const payments = record.payments.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new ProductSaleError("INVALID_PRODUCT_PAYMENT", "A payment is invalid.", 400);
    }
    const payment = entry as Record<string, unknown>;
    if (
      (payment.paymentType !== "tunai" && payment.paymentType !== "transfer") ||
      typeof payment.amount !== "number" ||
      !Number.isFinite(payment.amount) ||
      payment.amount <= 0 ||
      payment.amount > 999_999_999_999.99
    ) {
      throw new ProductSaleError("INVALID_PRODUCT_PAYMENT", "A payment is invalid.", 400);
    }
    return {
      paymentType: payment.paymentType as "tunai" | "transfer",
      amountCents: Math.round(payment.amount * 100),
    };
  });
  if (
    record.note !== undefined &&
    record.note !== null &&
    (typeof record.note !== "string" || record.note.length > 1000)
  ) {
    throw new ProductSaleError("INVALID_PRODUCT_SALE", "Sale note is invalid.", 400);
  }
  return {
    saleId,
    items: [...quantities].map(([productId, quantity]) => ({
      productId,
      quantity,
    })),
    payments,
    note: typeof record.note === "string" ? record.note.trim() || null : null,
  };
};

const serializeSale = <
  T extends {
    id: string;
    cashierName: string;
    totalAmount: Prisma.Decimal;
    note: string | null;
    createdAt: Date;
    items: Array<{
      id: string;
      productId: string;
      productName: string;
      quantity: number;
      unitPrice: Prisma.Decimal;
      lineTotal: Prisma.Decimal;
      categoryName?: string;
    }>;
    payments: Array<{
      id: string;
      paymentType: string;
      amount: Prisma.Decimal;
      createdAt: Date;
    }>;
  },
>(sale: T) => ({
  ...sale,
  totalAmount: sale.totalAmount.toNumber(),
  items: sale.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    productName: item.productName,
    quantity: item.quantity,
    unitPrice: item.unitPrice.toNumber(),
    lineTotal: item.lineTotal.toNumber(),
    ...(item.categoryName ? { categoryName: item.categoryName } : {}),
  })),
  payments: sale.payments.map((payment) => ({
    ...payment,
    amount: payment.amount.toNumber(),
  })),
});

export const getLocalProducts = async () => {
  const products = await prisma.localProduct.findMany({
    where: { isAvailable: true },
    include: {
      category: { select: { id: true, name: true } },
    },
    orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
  });
  return products.map((product) => ({
    ...product,
    price: product.price.toNumber(),
  }));
};

export const createLocalProductSale = async (
  principal: LocalPrincipal,
  input: unknown
) => {
  const request = parseRequest(input);
  const existingSale = await prisma.localProductSale.findUnique({
    where: { id: request.saleId },
    include: {
      items: true,
      payments: true,
    },
  });
  if (existingSale) {
    return { sale: serializeSale(existingSale), created: false };
  }

  const sortedProductIds = request.items
    .map((item) => item.productId)
    .sort();
  return prisma.$transaction(
    async (client) => {
      await client.$queryRaw<Array<{ lock: string }>>`
        SELECT pg_advisory_xact_lock(hashtextextended(${request.saleId}, 0))::text AS lock
      `;
      const replay = await client.localProductSale.findUnique({
        where: { id: request.saleId },
        include: { items: true, payments: true },
      });
      if (replay) return { sale: serializeSale(replay), created: false };

      for (const productId of sortedProductIds) {
        await client.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM local_products WHERE id = ${productId}::uuid FOR UPDATE
        `;
      }
      const products = await client.localProduct.findMany({
        where: { id: { in: sortedProductIds } },
      });
      if (products.length !== sortedProductIds.length) {
        throw new ProductSaleError("PRODUCT_NOT_FOUND", "A selected product is not available on this Local installation.", 409);
      }
      const productsById = new Map(products.map((product) => [product.id, product]));
      let totalCents = 0;
      const saleItems = request.items.map((item) => {
        const product = productsById.get(item.productId);
        if (!product || !product.isAvailable) {
          throw new ProductSaleError("PRODUCT_UNAVAILABLE", "A selected product is unavailable.", 409);
        }
        if (product.stockOnHand < item.quantity) {
          throw new ProductSaleError(
            "INSUFFICIENT_STOCK",
            `Stok ${product.name} tidak mencukupi.`,
            409
          );
        }
        const unitPriceCents = Math.round(product.price.toNumber() * 100);
        const lineTotalCents = unitPriceCents * item.quantity;
        totalCents += lineTotalCents;
        return {
          id: randomUUID(),
          inventoryMovementId: randomUUID(),
          productId: product.id,
          productName: product.name,
          quantity: item.quantity,
          unitPriceCents,
          lineTotalCents,
        };
      });
      if (totalCents <= 0 || !Number.isSafeInteger(totalCents)) {
        throw new ProductSaleError("INVALID_PRODUCT_SALE", "Sale total is invalid.", 400);
      }
      const paymentsTotalCents = request.payments.reduce(
        (sum, payment) => sum + payment.amountCents,
        0
      );
      if (paymentsTotalCents !== totalCents) {
        throw new ProductSaleError(
          "PAYMENT_TOTAL_MISMATCH",
          "Total pembayaran harus sama dengan total penjualan.",
          400
        );
      }
      const now = new Date();
      const sale = await client.localProductSale.create({
        data: {
          id: request.saleId,
          cashierGlobalId: principal.globalUserId,
          cashierName: principal.name,
          totalAmount: totalCents / 100,
          note: request.note,
          createdAt: now,
          items: {
            create: saleItems.map((item) => ({
              id: item.id,
              productId: item.productId,
              productName: item.productName,
              quantity: item.quantity,
              unitPrice: item.unitPriceCents / 100,
              lineTotal: item.lineTotalCents / 100,
            })),
          },
          payments: {
            create: request.payments.map((payment) => ({
              id: randomUUID(),
              paymentType: payment.paymentType,
              amount: payment.amountCents / 100,
              createdAt: now,
            })),
          },
        },
        include: { items: true, payments: true },
      });
      for (const item of saleItems) {
        await client.localProduct.update({
          where: { id: item.productId },
          data: { stockOnHand: { decrement: item.quantity }, updatedAt: now },
        });
        await client.localProductInventoryMovement.create({
          data: {
            id: item.inventoryMovementId,
            productId: item.productId,
            quantityDelta: -item.quantity,
            movementType: "sale",
            referenceId: sale.id,
            actorGlobalId: principal.globalUserId,
            actorName: principal.name,
            note: `Penjualan produk ${sale.id}`,
            occurredAt: now,
          },
        });
      }

      const [sequenceRow] = await client.$queryRaw<Array<{ sequence: bigint }>>`
        SELECT nextval('local_sync_event_sequence') AS sequence
      `;
      const sequence = Number(sequenceRow?.sequence);
      if (!Number.isSafeInteger(sequence) || sequence <= 0) {
        throw new Error("Local product sale sync sequence is outside the supported range.");
      }
      const event = {
        eventId: randomUUID(),
        installationId: principal.installationId,
        deviceId: principal.deviceId,
        sequence,
        eventType: "product_sale.completed",
        schemaVersion: 1,
        aggregateId: sale.id,
        aggregateVersion: 1,
        occurredAt: now.toISOString(),
        payload: {
          productSale: {
            id: sale.id,
            cashierGlobalId: principal.globalUserId,
            cashierName: principal.name,
            totalAmount: totalCents / 100,
            note: request.note,
            createdAt: now.toISOString(),
            items: saleItems.map((item) => ({
              id: item.id,
              inventoryMovementId: item.inventoryMovementId,
              productId: item.productId,
              productName: item.productName,
              quantity: item.quantity,
              unitPrice: item.unitPriceCents / 100,
              lineTotal: item.lineTotalCents / 100,
            })),
            payments: sale.payments.map((payment) => ({
              id: payment.id,
              paymentType: payment.paymentType,
              amount: payment.amount.toNumber(),
              createdAt: payment.createdAt.toISOString(),
            })),
          },
        },
      };
      await client.transactionOutbox.create({
        data: {
          eventId: event.eventId,
          sequence: BigInt(sequence),
          eventType: event.eventType,
          schemaVersion: event.schemaVersion,
          aggregateId: sale.id,
          aggregateVersion: 1n,
          occurredAt: now,
          payload: event as Prisma.InputJsonValue,
          syncStatus: "pending",
        },
      });
      return { sale: serializeSale(sale), created: true };
    },
    { maxWait: 10_000, timeout: 30_000 }
  );
};

export const changeLocalProductSalePaymentMethod = async (
  principal: LocalPrincipal,
  saleId: string
) => {
  if (!uuidPattern.test(saleId)) {
    throw new ProductSaleError("INVALID_PRODUCT_SALE", "Sale ID is invalid.", 400);
  }
  const cashierName =
    principal.role === "employee" ? principal.name : undefined;

  return prisma.$transaction(async (client) => {
    await client.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM local_product_sales
      WHERE id = ${saleId}::uuid
        AND (${cashierName ?? null}::text IS NULL OR cashier_name = ${cashierName ?? null}::text)
      FOR UPDATE
    `;
    const sale = await client.localProductSale.findFirst({
      where: {
        id: saleId,
        ...(cashierName ? { cashierName } : {}),
      },
      include: { items: true, payments: true },
    });
    if (!sale) {
      throw new ProductSaleError("PRODUCT_SALE_NOT_FOUND", "Product sale was not found.", 404);
    }
    if (sale.payments.length !== 1) {
      throw new ProductSaleError(
        "SPLIT_PAYMENT_NOT_SUPPORTED",
        "Payment-method correction is unavailable for split-payment history.",
        409
      );
    }

    const payment = sale.payments[0];
    if (
      Math.round(payment.amount.toNumber() * 100) !==
      Math.round(sale.totalAmount.toNumber() * 100)
    ) {
      throw new ProductSaleError(
        "PAYMENT_TOTAL_MISMATCH",
        "Payment records do not match the product sale total.",
        409
      );
    }
    if (payment.paymentType === "tunai") {
      return serializeSale(sale);
    }
    if (payment.paymentType !== "transfer") {
      throw new ProductSaleError(
        "PAYMENT_METHOD_NOT_CORRECTABLE",
        "Only transfer payments can be changed to tunai.",
        409
      );
    }

    await client.localProductPayment.update({
      where: { id: payment.id },
      data: { paymentType: "tunai" },
    });
    const updatedSale = await client.localProductSale.findUnique({
      where: { id: saleId },
      include: { items: true, payments: true },
    });
    if (!updatedSale) {
      throw new ProductSaleError(
        "PRODUCT_SALE_NOT_FOUND",
        "Product sale was not found.",
        404
      );
    }

    const priorEvent = await client.transactionOutbox.findFirst({
      where: {
        aggregateId: saleId,
        eventType: "product_sale.completed",
      },
      orderBy: { aggregateVersion: "desc" },
      select: { aggregateVersion: true },
    });
    if (!priorEvent) {
      throw new ProductSaleError(
        "PRODUCT_SALE_SYNC_STATE_MISSING",
        "The product sale synchronization snapshot is unavailable.",
        409
      );
    }
    const aggregateVersion = priorEvent.aggregateVersion + 1n;
    if (!Number.isSafeInteger(Number(aggregateVersion))) {
      throw new ProductSaleError(
        "PRODUCT_SALE_SYNC_VERSION_INVALID",
        "The product sale synchronization version is invalid.",
        409
      );
    }

    const [sequenceRow] = await client.$queryRaw<Array<{ sequence: bigint }>>`
      SELECT nextval('local_sync_event_sequence') AS sequence
    `;
    const sequence = Number(sequenceRow?.sequence);
    if (!Number.isSafeInteger(sequence) || sequence <= 0) {
      throw new Error("Local product sale sync sequence is outside the supported range.");
    }

    const movements = await client.localProductInventoryMovement.findMany({
      where: { referenceId: saleId, movementType: "sale" },
      select: { id: true, productId: true },
    });
    const movementIds = new Map(
      movements.map((movement) => [movement.productId, movement.id])
    );
    const items = updatedSale.items.map((item) => {
      const inventoryMovementId = movementIds.get(item.productId);
      if (!inventoryMovementId) {
        throw new ProductSaleError(
          "PRODUCT_SALE_SYNC_STATE_MISSING",
          "A product sale inventory snapshot is unavailable.",
          409
        );
      }
      return {
        id: item.id,
        inventoryMovementId,
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toNumber(),
        lineTotal: item.lineTotal.toNumber(),
      };
    });
    const occurredAt = new Date();
    const event = {
      eventId: randomUUID(),
      installationId: principal.installationId,
      deviceId: principal.deviceId,
      sequence,
      eventType: "product_sale.completed",
      schemaVersion: 1,
      aggregateId: saleId,
      aggregateVersion: Number(aggregateVersion),
      occurredAt: occurredAt.toISOString(),
      payload: {
        productSale: {
          id: updatedSale.id,
          cashierGlobalId: updatedSale.cashierGlobalId,
          cashierName: updatedSale.cashierName,
          totalAmount: updatedSale.totalAmount.toNumber(),
          note: updatedSale.note,
          createdAt: updatedSale.createdAt.toISOString(),
          items,
          payments: updatedSale.payments.map((entry) => ({
            id: entry.id,
            paymentType: entry.paymentType,
            amount: entry.amount.toNumber(),
            createdAt: entry.createdAt.toISOString(),
          })),
        },
      },
    };
    await client.transactionOutbox.create({
      data: {
        eventId: event.eventId,
        sequence: BigInt(sequence),
        eventType: event.eventType,
        schemaVersion: event.schemaVersion,
        aggregateId: saleId,
        aggregateVersion,
        occurredAt,
        payload: event as Prisma.InputJsonValue,
        syncStatus: "pending",
      },
    });
    return serializeSale(updatedSale);
  });
};

export const getLocalProductSales = async (
  from?: Date,
  to?: Date,
  cashierName?: string
) => {
  const sales = await prisma.localProductSale.findMany({
    where: {
      ...(cashierName ? { cashierName } : {}),
      createdAt: {
        ...(from ? { gte: from } : {}),
        ...(to ? { lt: to } : {}),
      },
    },
    include: {
      items: {
        include: {
          product: {
            select: { category: { select: { name: true } } },
          },
        },
      },
      payments: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return sales.map((sale) =>
    serializeSale({
      ...sale,
      items: sale.items.map((item) => ({
        ...item,
        categoryName: item.product.category.name,
      })),
    })
  );
};
