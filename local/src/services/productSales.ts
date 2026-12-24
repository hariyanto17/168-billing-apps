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
  orderType: "cafe" | "courier";
  paymentOption: "now" | "later";
  customerName: string | null;
  note?: string | null;
}

const parseItems = (
  value: unknown
): Array<{ productId: string; quantity: number }> => {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_SALE",
      "A sale needs between 1 and 100 products.",
      400
    );
  }
  const quantities = new Map<string, number>();
  for (const entry of value) {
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
    const quantity = (quantities.get(item.productId) ?? 0) + Number(item.quantity);
    if (!Number.isSafeInteger(quantity) || quantity > 1_000_000) {
      throw new ProductSaleError("INVALID_PRODUCT_SALE", "A sale item is invalid.", 400);
    }
    quantities.set(item.productId, quantity);
  }
  if (quantities.size > 100) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_SALE",
      "A sale has too many distinct products.",
      400
    );
  }
  return [...quantities].map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
};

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
  const items = parseItems(record.items);
  const orderType =
    record.orderType === undefined || record.orderType === "cafe"
      ? "cafe"
      : record.orderType === "courier"
        ? "courier"
        : null;
  if (!orderType) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_SALE",
      "Order type must be cafe or courier.",
      400
    );
  }
  if (
    record.customerName !== undefined &&
    record.customerName !== null &&
    (typeof record.customerName !== "string" ||
      record.customerName.trim().length > 200)
  ) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_SALE",
      "Customer name must be at most 200 characters.",
      400
    );
  }
  const paymentOption =
    record.paymentOption === undefined || record.paymentOption === "now"
      ? "now"
      : record.paymentOption === "later"
        ? "later"
        : null;
  if (!paymentOption) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_PAYMENT",
      "Payment option must be now or later.",
      400
    );
  }
  if (
    !Array.isArray(record.payments) ||
    record.payments.length !== (paymentOption === "now" ? 1 : 0)
  ) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_PAYMENT",
      paymentOption === "now"
        ? "A pay-now sale needs exactly one payment method."
        : "A pay-later sale cannot include a payment yet.",
      400
    );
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
    items,
    payments,
    orderType,
    paymentOption,
    customerName:
      typeof record.customerName === "string"
        ? record.customerName.trim() || null
        : null,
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
      if (
        request.paymentOption === "now" &&
        paymentsTotalCents !== totalCents
      ) {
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
          orderType: request.orderType,
          paymentOption: request.paymentOption,
          customerName: request.customerName,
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
          ...(request.paymentOption === "now"
            ? {
                payments: {
                  create: request.payments.map((payment) => ({
                    id: randomUUID(),
                    paymentType: payment.paymentType,
                    amount: payment.amountCents / 100,
                    createdAt: now,
                  })),
                },
              }
            : {}),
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

      if (request.paymentOption === "now") {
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
              billingSessionId: sale.billingSessionId,
              orderType: sale.orderType,
              customerName: sale.customerName,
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
      }
      return { sale: serializeSale(sale), created: true };
    },
    { maxWait: 10_000, timeout: 30_000 }
  );
};

interface TableCafeOrderRequest {
  saleId: string;
  tableId: string;
  items: Array<{ productId: string; quantity: number }>;
  paymentOption?: "now" | "later";
  paymentType?: "tunai" | "transfer";
}

const parseTableCafeOrderRequest = (input: unknown): TableCafeOrderRequest => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ProductSaleError("INVALID_PRODUCT_SALE", "Cafe order data is invalid.", 400);
  }
  const record = input as Record<string, unknown>;
  if (
    typeof record.saleId !== "string" ||
    !uuidPattern.test(record.saleId) ||
    typeof record.tableId !== "string" ||
    record.tableId.trim().length === 0 ||
    record.tableId.length > 128
  ) {
    throw new ProductSaleError("INVALID_PRODUCT_SALE", "Cafe order data is invalid.", 400);
  }
  if (
    record.paymentOption !== undefined &&
    record.paymentOption !== "now" &&
    record.paymentOption !== "later"
  ) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_PAYMENT",
      "Payment option must be now or later.",
      400
    );
  }
  if (
    record.paymentType !== undefined &&
    record.paymentType !== "tunai" &&
    record.paymentType !== "transfer"
  ) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_PAYMENT",
      "Payment type must be tunai or transfer.",
      400
    );
  }
  if (
    record.paymentOption === "now" &&
    record.paymentType === undefined
  ) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_PAYMENT",
      "A pay-now order needs a payment method.",
      400
    );
  }
  if (
    record.paymentOption === "later" &&
    record.paymentType !== undefined
  ) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_PAYMENT",
      "A pay-later order cannot include a payment method.",
      400
    );
  }
  return {
    saleId: record.saleId,
    tableId: record.tableId.trim(),
    items: parseItems(record.items),
    ...(record.paymentOption === "now" || record.paymentOption === "later"
      ? { paymentOption: record.paymentOption }
      : {}),
    ...(record.paymentType === "tunai" || record.paymentType === "transfer"
      ? { paymentType: record.paymentType }
      : {}),
  };
};

export const createTableCafeOrder = async (
  principal: LocalPrincipal,
  input: unknown
) => {
  const request = parseTableCafeOrderRequest(input);
  const sortedProductIds = request.items.map((item) => item.productId).sort();

  return prisma.$transaction(
    async (client) => {
      await client.$queryRaw<Array<{ lock: string }>>`
        SELECT pg_advisory_xact_lock(hashtextextended(${request.saleId}, 0))::text AS lock
      `;
      const replay = await client.localProductSale.findUnique({
        where: { id: request.saleId },
        include: { items: true, payments: true },
      });
      if (replay) {
        if (
          replay.billingSessionId === null ||
          replay.cashierGlobalId !== principal.globalUserId
        ) {
          throw new ProductSaleError(
            "PRODUCT_SALE_ID_CONFLICT",
            "Cafe order ID is already in use.",
            409
          );
        }
        return { sale: serializeSale(replay), created: false };
      }

      const [session] = await client.$queryRaw<
        Array<{
          id: string;
          relayNumber: number;
          customerName: string;
          paymentOption: string;
        }>
      >`
        SELECT
          id,
          relay_number AS "relayNumber",
          customer_name AS "customerName",
          payment_option AS "paymentOption"
        FROM billing_sessions
        WHERE table_id = ${request.tableId} AND status = 'active'
        ORDER BY started_at DESC
        LIMIT 1
        FOR UPDATE
      `;
      if (!session) {
        throw new ProductSaleError(
          "TABLE_SESSION_NOT_ACTIVE",
          "Cafe orders can only be added while the table is active.",
          409
        );
      }
      if (
        session.paymentOption === "later" &&
        request.paymentOption === "now"
      ) {
        throw new ProductSaleError(
          "TABLE_PAYMENT_OPTION_MISMATCH",
          "This table's Cafe orders are paid with its Open Bill.",
          409
        );
      }
      const paymentOption =
        request.paymentOption ??
        (session.paymentOption === "later" ? "later" : "now");
      const payImmediately =
        session.paymentOption === "now" &&
        request.paymentOption === "now" &&
        request.paymentType !== undefined;

      for (const productId of sortedProductIds) {
        await client.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM local_products WHERE id = ${productId}::uuid FOR UPDATE
        `;
      }
      const products = await client.localProduct.findMany({
        where: { id: { in: sortedProductIds } },
      });
      if (products.length !== sortedProductIds.length) {
        throw new ProductSaleError(
          "PRODUCT_NOT_FOUND",
          "A selected product is not available on this Local installation.",
          409
        );
      }
      const productsById = new Map(products.map((product) => [product.id, product]));
      let totalCents = 0;
      const saleItems = request.items.map((item) => {
        const product = productsById.get(item.productId);
        if (!product || !product.isAvailable) {
          throw new ProductSaleError(
            "PRODUCT_UNAVAILABLE",
            "A selected product is unavailable.",
            409
          );
        }
        const unitPriceCents = Math.round(product.price.toNumber() * 100);
        const lineTotalCents = unitPriceCents * item.quantity;
        totalCents += lineTotalCents;
        return {
          id: randomUUID(),
          inventoryMovementId: randomUUID(),
          productId: item.productId,
          productName: product.name,
          quantity: item.quantity,
          unitPriceCents,
          lineTotalCents,
        };
      });
      if (totalCents <= 0 || !Number.isSafeInteger(totalCents)) {
        throw new ProductSaleError("INVALID_PRODUCT_SALE", "Sale total is invalid.", 400);
      }

      const now = new Date();
      const sale = await client.localProductSale.create({
        data: {
          id: request.saleId,
          billingSessionId: session.id,
          orderType: "table",
          paymentOption,
          customerName: session.customerName,
          cashierGlobalId: principal.globalUserId,
          cashierName: principal.name,
          totalAmount: totalCents / 100,
          note: `Bermain di Meja ${session.relayNumber}`,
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
          ...(payImmediately && request.paymentType
            ? {
                payments: {
                  create: {
                    id: randomUUID(),
                    paymentType: request.paymentType,
                    amount: totalCents / 100,
                    createdAt: now,
                  },
                },
              }
            : {}),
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
            note: `Cafe order ${sale.id}`,
            occurredAt: now,
          },
        });
      }
      if (payImmediately) {
        await enqueueProductSaleSnapshot(client, sale.id);
      }

      return { sale: serializeSale(sale), created: true };
    },
    { maxWait: 10_000, timeout: 30_000 }
  );
};

const enqueueProductSaleSnapshot = async (
  client: Prisma.TransactionClient,
  saleId: string
): Promise<void> => {
  const existingEvent = await client.transactionOutbox.findFirst({
    where: { aggregateId: saleId, eventType: "product_sale.completed" },
    select: { eventId: true },
  });
  if (existingEvent) return;

  const sale = await client.localProductSale.findUnique({
    where: { id: saleId },
    include: { items: true, payments: true },
  });
  if (!sale || sale.payments.length !== 1) {
    throw new ProductSaleError(
      "PRODUCT_SALE_SYNC_STATE_MISSING",
      "The paid cafe order is unavailable for synchronization.",
      409
    );
  }
  const paymentTotalCents = sale.payments.reduce(
    (sum, payment) => sum + Math.round(payment.amount.toNumber() * 100),
    0
  );
  if (
    paymentTotalCents !== Math.round(sale.totalAmount.toNumber() * 100)
  ) {
    throw new ProductSaleError(
      "PAYMENT_TOTAL_MISMATCH",
      "Cafe order payment does not match its total.",
      409
    );
  }

  const movements = await client.localProductInventoryMovement.findMany({
    where: { referenceId: saleId, movementType: "sale" },
    select: { id: true, productId: true },
  });
  const movementIds = new Map(
    movements.map((movement) => [movement.productId, movement.id])
  );
  const items = sale.items.map((item) => {
    const inventoryMovementId = movementIds.get(item.productId);
    if (!inventoryMovementId) {
      throw new ProductSaleError(
        "PRODUCT_SALE_SYNC_STATE_MISSING",
        "A cafe order inventory snapshot is unavailable.",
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
  const [sequenceRow] = await client.$queryRaw<Array<{ sequence: bigint }>>`
    SELECT nextval('local_sync_event_sequence') AS sequence
  `;
  const sequence = Number(sequenceRow?.sequence);
  if (!Number.isSafeInteger(sequence) || sequence <= 0) {
    throw new Error("Local product sale sync sequence is outside the supported range.");
  }
  const identity = await client.localInstallation.findUnique({
    where: { id: 1 },
    select: { installationId: true, deviceId: true },
  });
  if (!identity?.installationId || !identity.deviceId) {
    throw new ProductSaleError(
      "IDENTITY_MISSING",
      "Local installation identity is unavailable.",
      409
    );
  }
  const occurredAt = new Date();
  const event = {
    eventId: randomUUID(),
    installationId: identity.installationId,
    deviceId: identity.deviceId,
    sequence,
    eventType: "product_sale.completed",
    schemaVersion: 1,
    aggregateId: sale.id,
    aggregateVersion: 1,
    occurredAt: occurredAt.toISOString(),
    payload: {
      productSale: {
        id: sale.id,
        billingSessionId: sale.billingSessionId,
        orderType: sale.orderType,
        customerName: sale.customerName,
        cashierGlobalId: sale.cashierGlobalId,
        cashierName: sale.cashierName,
        totalAmount: sale.totalAmount.toNumber(),
        note: sale.note,
        createdAt: sale.createdAt.toISOString(),
        items,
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
      occurredAt,
      payload: event as Prisma.InputJsonValue,
      syncStatus: "pending",
    },
  });
};

export const settleTableCafeOrders = async (
  client: Prisma.TransactionClient,
  billingSessionId: string,
  paymentType: "tunai" | "transfer",
  onlyPaymentOption?: "now" | "later"
): Promise<void> => {
  const sales = await client.localProductSale.findMany({
    where: {
      billingSessionId,
      payments: { none: {} },
      ...(onlyPaymentOption ? { paymentOption: onlyPaymentOption } : {}),
    },
    include: { payments: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  for (const sale of sales) {
    await client.localProductPayment.create({
      data: {
        id: randomUUID(),
        saleId: sale.id,
        paymentType,
        amount: sale.totalAmount,
      },
    });
    await enqueueProductSaleSnapshot(client, sale.id);
  }
};

export const getLocalProductOpenBills = async (
  principal: LocalPrincipal,
  saleId?: string
) => {
  if (saleId !== undefined && !uuidPattern.test(saleId)) {
    throw new ProductSaleError(
      "INVALID_PRODUCT_SALE",
      "Sale ID is invalid.",
      400
    );
  }
  const sales = await prisma.localProductSale.findMany({
    where: {
      ...(saleId ? { id: saleId } : {}),
      ...(principal.role === "employee"
        ? { cashierName: principal.name }
        : {}),
      paymentOption: "later",
      payments: { none: {} },
      OR: [
        { billingSessionId: null },
        {
          orderType: "table",
          billingSession: { is: { paymentOption: "now" } },
        },
      ],
    },
    include: {
      items: true,
      payments: true,
      billingSession: { select: { relayNumber: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return sales.map(({ billingSession, ...sale }) => ({
    ...serializeSale(sale),
    relayNumber: billingSession?.relayNumber ?? null,
  }));
};

export const payLocalProductSale = async (
  principal: LocalPrincipal,
  saleId: string,
  paymentType: "tunai" | "transfer"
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
      throw new ProductSaleError(
        "PRODUCT_SALE_NOT_FOUND",
        "Open product bill was not found.",
        404
      );
    }
    if (sale.paymentOption !== "later") {
      throw new ProductSaleError(
        "PRODUCT_SALE_NOT_OPEN_BILL",
        "This product sale is not waiting for payment.",
        409
      );
    }
    if (sale.payments.length > 0) {
      if (
        sale.payments.length === 1 &&
        Math.round(sale.payments[0].amount.toNumber() * 100) ===
          Math.round(sale.totalAmount.toNumber() * 100)
      ) {
        return { sale: serializeSale(sale), paid: false };
      }
      throw new ProductSaleError(
        "PAYMENT_TOTAL_MISMATCH",
        "Product payment records do not match the bill total.",
        409
      );
    }
    if (
      sale.billingSessionId &&
      sale.orderType === "table" &&
      sale.paymentOption === "later"
    ) {
      const session = await client.billingSession.findUnique({
        where: { id: sale.billingSessionId },
        select: { paymentOption: true },
      });
      if (session?.paymentOption === "later") {
        throw new ProductSaleError(
          "PRODUCT_SALE_BELONGS_TO_TABLE_BILL",
          "This product order must be paid together with its table Open Bill.",
          409
        );
      }
    }

    await client.localProductPayment.create({
      data: {
        id: randomUUID(),
        saleId: sale.id,
        paymentType,
        amount: sale.totalAmount,
      },
    });
    await enqueueProductSaleSnapshot(client, sale.id);
    const paidSale = await client.localProductSale.findUnique({
      where: { id: sale.id },
      include: { items: true, payments: true },
    });
    if (!paidSale) {
      throw new ProductSaleError(
        "PRODUCT_SALE_NOT_FOUND",
        "Open product bill was not found after payment.",
        409
      );
    }
    return { sale: serializeSale(paidSale), paid: true };
  });
};

export const getPendingTableCafeOrders = async (billingSessionIds: string[]) => {
  if (billingSessionIds.length === 0) return [];
  const sales = await prisma.localProductSale.findMany({
    where: {
      billingSessionId: { in: billingSessionIds },
      payments: { none: {} },
    },
    include: { items: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return sales.map((sale) => ({
    billingSessionId: sale.billingSessionId!,
    totalAmount: sale.totalAmount.toNumber(),
    items: sale.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice.toNumber(),
      lineTotal: item.lineTotal.toNumber(),
    })),
  }));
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
          billingSessionId: updatedSale.billingSessionId,
          orderType: updatedSale.orderType,
          customerName: updatedSale.customerName,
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
      payments: { some: {} },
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
