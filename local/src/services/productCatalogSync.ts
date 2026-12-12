import { prisma } from "../db/prisma";
import { createCloudDeviceAuthorization } from "./authService";
import { getCloudApiBase } from "./cloudApi";

interface ProductCatalogResponse {
  status?: string;
  data?: {
    categories?: Array<{
      id: string;
      name: string;
      description: string | null;
      isActive: boolean;
      updatedAt: string;
    }>;
    products?: Array<{
      id: string;
      name: string;
      description: string | null;
      imageUrl: string | null;
      categoryId: string;
      price: number;
      isAvailable: boolean;
      priceRevision: number;
      updatedAt: string;
    }>;
    movements?: Array<{
      id: string;
      cloudSequence: string;
      productId: string;
      quantityDelta: number;
      movementType: string;
      referenceId: string | null;
      actorGlobalId: string | null;
      actorName: string;
      note: string | null;
      occurredAt: string;
    }>;
    nextCursor?: string;
    hasMore?: boolean;
  };
}

export const synchronizeProductCatalog = async (): Promise<void> => {
  const state = await prisma.localProductSyncState.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
  let cursor = state.cloudSequence;

  for (;;) {
    const url = new URL(`${getCloudApiBase()}/api/sync/products`);
    url.searchParams.set("after", cursor.toString());
    const response = await fetch(url, {
      headers: { authorization: await createCloudDeviceAuthorization() },
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await response.json().catch(() => null)) as
      | ProductCatalogResponse
      | null;
    if (!response.ok || body?.status !== "success" || !body.data) {
      throw new Error(
        `Cloud product catalog sync failed with HTTP ${response.status}.`
      );
    }

    const { categories, products, movements, nextCursor, hasMore } = body.data;
    if (
      !Array.isArray(categories) ||
      !Array.isArray(products) ||
      !Array.isArray(movements) ||
      typeof nextCursor !== "string" ||
      !/^\d{1,20}$/.test(nextCursor) ||
      typeof hasMore !== "boolean"
    ) {
      throw new Error("Cloud returned an invalid product catalog response.");
    }
    const nextSequence = BigInt(nextCursor);
    if (nextSequence < cursor) {
      throw new Error("Cloud product synchronization cursor moved backwards.");
    }

    await prisma.$transaction(
      async (client) => {
        for (const category of categories) {
          await client.localProductCategory.upsert({
            where: { id: category.id },
            create: {
              id: category.id,
              name: category.name,
              description: category.description,
              isActive: category.isActive,
              updatedAt: new Date(category.updatedAt),
            },
            update: {
              name: category.name,
              description: category.description,
              isActive: category.isActive,
              updatedAt: new Date(category.updatedAt),
            },
          });
        }
        for (const product of products) {
          await client.localProduct.upsert({
            where: { id: product.id },
            create: {
              id: product.id,
              name: product.name,
              description: product.description,
              imageUrl: product.imageUrl,
              categoryId: product.categoryId,
              price: product.price,
              stockOnHand: 0,
              isAvailable: product.isAvailable,
              priceRevision: product.priceRevision,
              updatedAt: new Date(product.updatedAt),
            },
            update: {
              name: product.name,
              description: product.description,
              imageUrl: product.imageUrl,
              categoryId: product.categoryId,
              price: product.price,
              isAvailable: product.isAvailable,
              priceRevision: product.priceRevision,
              updatedAt: new Date(product.updatedAt),
            },
          });
        }
        for (const movement of movements) {
          const cloudSequence = BigInt(movement.cloudSequence);
          const existing =
            await client.localProductInventoryMovement.findUnique({
              where: { id: movement.id },
              select: { id: true, cloudSequence: true },
            });
          if (existing) {
            if (
              existing.cloudSequence !== null &&
              existing.cloudSequence !== cloudSequence
            ) {
              throw new Error(
                "A product inventory movement was assigned a conflicting Cloud sequence."
              );
            }
            if (existing.cloudSequence === null) {
              await client.localProductInventoryMovement.update({
                where: { id: movement.id },
                data: { cloudSequence },
              });
            }
            continue;
          }
          await client.localProductInventoryMovement.create({
            data: {
              id: movement.id,
              productId: movement.productId,
              cloudSequence,
              quantityDelta: movement.quantityDelta,
              movementType: movement.movementType,
              referenceId: movement.referenceId,
              actorGlobalId: movement.actorGlobalId,
              actorName: movement.actorName,
              note: movement.note,
              occurredAt: new Date(movement.occurredAt),
            },
          });
          await client.localProduct.update({
            where: { id: movement.productId },
            data: { stockOnHand: { increment: movement.quantityDelta } },
          });
        }
        await client.localProductSyncState.update({
          where: { id: 1 },
          data: { cloudSequence: nextSequence, updatedAt: new Date() },
        });
      },
      { maxWait: 10_000, timeout: 30_000 }
    );
    cursor = nextSequence;
    if (!hasMore) return;
  }
};
