import { randomUUID } from "crypto";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import type { CloudPrincipal } from "./authService";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ProductError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
    this.name = "ProductError";
  }
}

type JsonRecord = Record<string, unknown>;

const productMovementLock = 7_102_612_052_230n;

export const lockProductInventorySequence = async (
  client: Prisma.TransactionClient
): Promise<void> => {
  await client.$queryRaw`
    SELECT pg_advisory_xact_lock(${productMovementLock})::text
  `;
};

const isRecord = (value: unknown): value is JsonRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const requiredText = (
  value: unknown,
  field: string,
  maxLength: number
): string => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new ProductError("INVALID_PRODUCT", `${field} is required.`, 400);
  }
  return value.trim();
};

const optionalText = (
  value: unknown,
  field: string,
  maxLength: number
): string | null => {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > maxLength) {
    throw new ProductError("INVALID_PRODUCT", `${field} is invalid.`, 400);
  }
  return value.trim() || null;
};

const parsePrice = (value: unknown): number => {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 999_999_999_999.99
  ) {
    throw new ProductError("INVALID_PRICE", "Product price is invalid.", 400);
  }
  return Math.round(value * 100) / 100;
};

const parseStock = (value: unknown): number => {
  if (!Number.isSafeInteger(value) || Number(value) < 0 || Number(value) > 1_000_000_000) {
    throw new ProductError("INVALID_STOCK", "Stock must be a non-negative whole number.", 400);
  }
  return Number(value);
};

const requireUuid = (value: unknown, field: string): string => {
  if (typeof value !== "string" || !uuidPattern.test(value)) {
    throw new ProductError("INVALID_PRODUCT", `${field} is invalid.`, 400);
  }
  return value;
};

const serializeProduct = <
  T extends {
    id: string;
    name: string;
    description: string | null;
    imageUrl: string | null;
    categoryId: string;
    price: Prisma.Decimal;
    stockOnHand: number;
    isAvailable: boolean;
    priceRevision: number;
    createdAt: Date;
    updatedAt: Date;
    category: { id: string; name: string; description: string | null };
  },
>(
  product: T
) => ({
  ...product,
  price: product.price.toNumber(),
});

export const getProductCategories = async () =>
  prisma.productCategory.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

export const getProductCategory = async (categoryId: string) => {
  const id = requireUuid(categoryId, "Category ID");
  const category = await prisma.productCategory.findUnique({ where: { id } });
  if (!category) {
    throw new ProductError("CATEGORY_NOT_FOUND", "Category was not found.", 404);
  }
  return category;
};

export const createProductCategory = async (input: unknown) => {
  if (!isRecord(input)) {
    throw new ProductError("INVALID_CATEGORY", "Category data is invalid.", 400);
  }
  const name = requiredText(input.name, "Category name", 100);
  const description = optionalText(input.description, "Description", 500);
  try {
    return await prisma.productCategory.create({
      data: { name, description },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ProductError("CATEGORY_EXISTS", "Category name already exists.", 409);
    }
    throw error;
  }
};

export const updateProductCategory = async (
  categoryId: string,
  input: unknown
) => {
  const id = requireUuid(categoryId, "Category ID");
  if (!isRecord(input)) {
    throw new ProductError("INVALID_CATEGORY", "Category data is invalid.", 400);
  }
  const data: {
    name?: string;
    description?: string | null;
    isActive?: boolean;
  } = {};
  if (input.name !== undefined) data.name = requiredText(input.name, "Category name", 100);
  if (input.description !== undefined) {
    data.description = optionalText(input.description, "Description", 500);
  }
  if (input.isActive !== undefined) {
    if (typeof input.isActive !== "boolean") {
      throw new ProductError("INVALID_CATEGORY", "Category status must be boolean.", 400);
    }
    data.isActive = input.isActive;
  }
  if (!Object.keys(data).length) {
    throw new ProductError("INVALID_CATEGORY", "No category changes were provided.", 400);
  }
  try {
    return await prisma.productCategory.update({
      where: { id },
      data: { ...data, updatedAt: new Date() },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new ProductError("CATEGORY_NOT_FOUND", "Category was not found.", 404);
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ProductError("CATEGORY_EXISTS", "Category name already exists.", 409);
    }
    throw error;
  }
};

export const archiveProductCategory = async (categoryId: string) => {
  const id = requireUuid(categoryId, "Category ID");
  const category = await prisma.productCategory.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!category) {
    throw new ProductError("CATEGORY_NOT_FOUND", "Category was not found.", 404);
  }
  const products = await prisma.product.count({ where: { categoryId: id } });
  if (products > 0) {
    throw new ProductError(
      "CATEGORY_IN_USE",
      "Move or archive this category's products before deleting it.",
      409
    );
  }
  await prisma.productCategory.update({
    where: { id },
    data: { isActive: false, updatedAt: new Date() },
  });
};

export const getProducts = async (
  includeUnavailable = true,
  categoryId?: string
) => {
  const id = categoryId ? requireUuid(categoryId, "Category ID") : undefined;
  const products = await prisma.product.findMany({
    where: {
      ...(includeUnavailable ? {} : { isAvailable: true }),
      ...(id ? { categoryId: id } : {}),
    },
    include: {
      category: { select: { id: true, name: true, description: true } },
    },
    orderBy: [{ isAvailable: "desc" }, { name: "asc" }],
  });
  return products.map(serializeProduct);
};

export const getProduct = async (productId: string) => {
  const id = requireUuid(productId, "Product ID");
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, name: true, description: true } },
    },
  });
  if (!product) {
    throw new ProductError("PRODUCT_NOT_FOUND", "Product was not found.", 404);
  }
  return serializeProduct(product);
};

const validateProductInput = async (input: JsonRecord) => {
  const name = requiredText(input.name, "Product name", 200);
  const description = optionalText(input.description, "Description", 2000);
  const imageUrl = optionalText(input.imageUrl, "Image URL", 2048);
  const categoryId = requireUuid(input.categoryId, "Category ID");
  const price = parsePrice(input.price);
  const initialStock = parseStock(input.initialStock ?? 0);
  const category = await prisma.productCategory.findUnique({
    where: { id: categoryId },
    select: { id: true, isActive: true },
  });
  if (!category || !category.isActive) {
    throw new ProductError("CATEGORY_NOT_FOUND", "An active category is required.", 400);
  }
  return { name, description, imageUrl, categoryId, price, initialStock };
};

export const createProduct = async (
  principal: CloudPrincipal,
  input: unknown
) => {
  if (!isRecord(input)) {
    throw new ProductError("INVALID_PRODUCT", "Product data is invalid.", 400);
  }
  const productInput = await validateProductInput(input);
  const productId = randomUUID();
  const now = new Date();
  const actorUserId = BigInt(principal.id);
  return prisma.$transaction(async (client) => {
    const product = await client.product.create({
      data: {
        id: productId,
        name: productInput.name,
        description: productInput.description,
        imageUrl: productInput.imageUrl,
        categoryId: productInput.categoryId,
        price: productInput.price,
        stockOnHand: productInput.initialStock,
      },
      include: {
        category: { select: { id: true, name: true, description: true } },
      },
    });
    await client.productPriceHistory.create({
      data: {
        productId,
        previousPrice: null,
        newPrice: productInput.price,
        actorUserId,
        actorGlobalId: principal.globalUserId,
        actorName: principal.name,
        reason: "Harga awal",
      },
    });
    if (productInput.initialStock > 0) {
      await lockProductInventorySequence(client);
      await client.productInventoryMovement.create({
        data: {
          productId,
          quantityDelta: productInput.initialStock,
          movementType: "stock_in",
          actorUserId,
          actorGlobalId: principal.globalUserId,
          actorName: principal.name,
          note: "Stok awal",
          occurredAt: now,
        },
      });
    }
    return serializeProduct(product);
  });
};

export const updateProduct = async (
  principal: CloudPrincipal,
  productId: string,
  input: unknown
) => {
  const id = requireUuid(productId, "Product ID");
  if (!isRecord(input)) {
    throw new ProductError("INVALID_PRODUCT", "Product data is invalid.", 400);
  }
  return prisma.$transaction(async (client) => {
    await client.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM products WHERE id = ${id}::uuid FOR UPDATE
    `;
    const current = await client.product.findUnique({ where: { id } });
    if (!current) {
      throw new ProductError("PRODUCT_NOT_FOUND", "Product was not found.", 404);
    }
    const data: {
      name?: string;
      description?: string | null;
      imageUrl?: string | null;
      categoryId?: string;
      price?: number;
      isAvailable?: boolean;
      priceRevision?: number;
      updatedAt: Date;
    } = { updatedAt: new Date() };
    if (input.name !== undefined) data.name = requiredText(input.name, "Product name", 200);
    if (input.description !== undefined) data.description = optionalText(input.description, "Description", 2000);
    if (input.imageUrl !== undefined) data.imageUrl = optionalText(input.imageUrl, "Image URL", 2048);
    if (input.categoryId !== undefined) {
      const categoryId = requireUuid(input.categoryId, "Category ID");
      const category = await client.productCategory.findUnique({
        where: { id: categoryId },
        select: { id: true, isActive: true },
      });
      if (!category || !category.isActive) {
        throw new ProductError("CATEGORY_NOT_FOUND", "An active category is required.", 400);
      }
      data.categoryId = categoryId;
    }
    if (input.price !== undefined) {
      const price = parsePrice(input.price);
      if (price !== current.price.toNumber()) {
        data.price = price;
        data.priceRevision = current.priceRevision + 1;
        await client.productPriceHistory.create({
          data: {
            productId: id,
            previousPrice: current.price,
            newPrice: price,
            actorUserId: BigInt(principal.id),
            actorGlobalId: principal.globalUserId,
            actorName: principal.name,
            reason: optionalText(input.priceChangeReason, "Price change reason", 500),
          },
        });
      }
    }
    if (input.isAvailable !== undefined) {
      if (typeof input.isAvailable !== "boolean") {
        throw new ProductError("INVALID_PRODUCT", "Availability must be boolean.", 400);
      }
      data.isAvailable = input.isAvailable;
    }
    if (Object.keys(data).length === 1) {
      throw new ProductError("INVALID_PRODUCT", "No product changes were provided.", 400);
    }
    const updated = await client.product.update({
      where: { id },
      data,
      include: {
        category: { select: { id: true, name: true, description: true } },
      },
    });
    return serializeProduct(updated);
  });
};

export const archiveProduct = async (productId: string) => {
  const id = requireUuid(productId, "Product ID");
  try {
    return await prisma.product.update({
      where: { id },
      data: { isAvailable: false, updatedAt: new Date() },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new ProductError("PRODUCT_NOT_FOUND", "Product was not found.", 404);
    }
    throw error;
  }
};

export const adjustProductStock = async (
  principal: CloudPrincipal,
  productId: string,
  input: unknown
) => {
  const id = requireUuid(productId, "Product ID");
  if (!isRecord(input)) {
    throw new ProductError("INVALID_STOCK", "Stock adjustment is invalid.", 400);
  }
  if (
    !Number.isSafeInteger(input.quantityDelta) ||
    input.quantityDelta === 0 ||
    Math.abs(Number(input.quantityDelta)) > 1_000_000_000
  ) {
    throw new ProductError("INVALID_STOCK", "Enter a non-zero whole-number stock adjustment.", 400);
  }
  const quantityDelta = Number(input.quantityDelta);
  const note = requiredText(input.note, "Adjustment reason", 500);
  return prisma.$transaction(async (client) => {
    await lockProductInventorySequence(client);
    await client.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM products WHERE id = ${id}::uuid FOR UPDATE
    `;
    const product = await client.product.findUnique({ where: { id } });
    if (!product) {
      throw new ProductError("PRODUCT_NOT_FOUND", "Product was not found.", 404);
    }
    const resultingStock = product.stockOnHand + quantityDelta;
    if (resultingStock < 0) {
      throw new ProductError("INSUFFICIENT_STOCK", "Stock adjustment cannot make inventory negative.", 409);
    }
    await client.product.update({
      where: { id },
      data: { stockOnHand: resultingStock, updatedAt: new Date() },
    });
    const movement = await client.productInventoryMovement.create({
      data: {
        productId: id,
        quantityDelta,
        movementType: quantityDelta > 0 ? "stock_in" : "adjustment",
        actorUserId: BigInt(principal.id),
        actorGlobalId: principal.globalUserId,
        actorName: principal.name,
        note,
      },
    });
    return { stockOnHand: resultingStock, movement };
  });
};

export const getProductPriceHistory = async (productId: string) => {
  const id = requireUuid(productId, "Product ID");
  const history = await prisma.productPriceHistory.findMany({
    where: { productId: id },
    orderBy: [{ changedAt: "desc" }, { id: "desc" }],
  });
  return history.map((entry) => ({
    ...entry,
    previousPrice: entry.previousPrice?.toNumber() ?? null,
    newPrice: entry.newPrice.toNumber(),
  }));
};

export const getProductInventoryHistory = async (productId: string) => {
  const id = requireUuid(productId, "Product ID");
  return prisma.productInventoryMovement.findMany({
    where: { productId: id },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
  });
};

export const getProductsForLocalSync = async (after: bigint) => {
  const [categories, products, movements] = await Promise.all([
    prisma.productCategory.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,
        updatedAt: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        imageUrl: true,
        categoryId: true,
        price: true,
        isAvailable: true,
        priceRevision: true,
        updatedAt: true,
      },
      orderBy: { id: "asc" },
    }),
    prisma.productInventoryMovement.findMany({
      where: { cloudSequence: { gt: after } },
      orderBy: { cloudSequence: "asc" },
      take: 200,
      select: {
        id: true,
        cloudSequence: true,
        productId: true,
        quantityDelta: true,
        movementType: true,
        referenceId: true,
        actorGlobalId: true,
        actorName: true,
        note: true,
        occurredAt: true,
      },
    }),
  ]);
  return {
    categories,
    products: products.map((product) => ({
      ...product,
      price: product.price.toNumber(),
    })),
    movements: movements.map((movement) => ({
      ...movement,
      cloudSequence: movement.cloudSequence.toString(),
    })),
    nextCursor:
      movements.length > 0
        ? movements[movements.length - 1].cloudSequence.toString()
        : after.toString(),
    hasMore: movements.length === 200,
  };
};
