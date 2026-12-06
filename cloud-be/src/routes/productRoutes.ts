import { Request, Response, Router } from "express";
import {
  requireCloudAuth,
  requireCloudPermission,
  requireLocalCloudSharedSecret,
} from "../middleware/auth";
import {
  ProductError,
  adjustProductStock,
  archiveProduct,
  archiveProductCategory,
  createProduct,
  createProductCategory,
  getProduct,
  getProductCategory,
  getProductCategories,
  getProductInventoryHistory,
  getProductPriceHistory,
  getProducts,
  getProductsForLocalSync,
  updateProduct,
  updateProductCategory,
} from "../services/productService";

const router = Router();
const admin = [requireCloudAuth, requireCloudPermission("pricing:manage")];
const routeParam = (request: Request, name: string): string => {
  const value = request.params[name];
  return typeof value === "string" ? value : "";
};

const sendProductError = (
  response: Response,
  error: unknown,
  fallback: string
): void => {
  const productError =
    error instanceof ProductError
      ? error
      : new ProductError("PRODUCT_UNAVAILABLE", fallback, 503);
  if (!(error instanceof ProductError)) {
    const errorCode =
      error instanceof Error && "code" in error &&
      typeof error.code === "string"
        ? `, code=${error.code}`
        : "";
    console.error(
      `[Products] Request failed (${error instanceof Error ? error.name : "unknown"}${errorCode}).`
    );
  }
  response.status(productError.httpStatus).json({
    status: "error",
    code: productError.code,
    message: productError.message,
    data: null,
    meta: {},
  });
};

router.get("/product-categories", ...admin, async (_request, response) => {
  try {
    response.json({
      success: true,
      data: await getProductCategories(),
      message: "Product categories loaded.",
    });
  } catch (error) {
    sendProductError(response, error, "Product categories are unavailable.");
  }
});

router.get("/product-categories/:id", ...admin, async (request, response) => {
  try {
    response.json({
      success: true,
      data: await getProductCategory(routeParam(request, "id")),
      message: "Product category loaded.",
    });
  } catch (error) {
    sendProductError(response, error, "Product category is unavailable.");
  }
});

router.post("/product-categories", ...admin, async (request, response) => {
  try {
    response.status(201).json({
      success: true,
      data: await createProductCategory(request.body),
      message: "Product category created.",
    });
  } catch (error) {
    sendProductError(response, error, "Product category could not be created.");
  }
});

router.patch("/product-categories/:id", ...admin, async (request, response) => {
  try {
    response.json({
      success: true,
      data: await updateProductCategory(routeParam(request, "id"), request.body),
      message: "Product category updated.",
    });
  } catch (error) {
    sendProductError(response, error, "Product category could not be updated.");
  }
});

router.delete("/product-categories/:id", ...admin, async (request, response) => {
  try {
    await archiveProductCategory(routeParam(request, "id"));
    response.json({
      success: true,
      data: null,
      message: "Product category archived.",
    });
  } catch (error) {
    sendProductError(response, error, "Product category could not be archived.");
  }
});

router.get("/products", ...admin, async (request, response) => {
  try {
    const includeUnavailable = request.query.includeUnavailable !== "false";
    const categoryId =
      typeof request.query.categoryId === "string"
        ? request.query.categoryId
        : undefined;
    response.json({
      success: true,
      data: await getProducts(includeUnavailable, categoryId),
      message: "Products loaded.",
    });
  } catch (error) {
    sendProductError(response, error, "Products are unavailable.");
  }
});

router.get("/products/:id", ...admin, async (request, response) => {
  try {
    response.json({
      success: true,
      data: await getProduct(routeParam(request, "id")),
      message: "Product loaded.",
    });
  } catch (error) {
    sendProductError(response, error, "Product is unavailable.");
  }
});

router.post("/products", ...admin, async (request, response) => {
  try {
    const principal = request.cloudPrincipal;
    if (!principal) {
      throw new ProductError("UNAUTHORIZED", "A Cloud administrator session is required.", 401);
    }
    response.status(201).json({
      success: true,
      data: await createProduct(principal, request.body),
      message: "Product created.",
    });
  } catch (error) {
    sendProductError(response, error, "Product could not be created.");
  }
});

router.patch("/products/:id", ...admin, async (request, response) => {
  try {
    const principal = request.cloudPrincipal;
    if (!principal) {
      throw new ProductError("UNAUTHORIZED", "A Cloud administrator session is required.", 401);
    }
    response.json({
      success: true,
      data: await updateProduct(principal, routeParam(request, "id"), request.body),
      message: "Product updated.",
    });
  } catch (error) {
    sendProductError(response, error, "Product could not be updated.");
  }
});

router.delete("/products/:id", ...admin, async (request, response) => {
  try {
    await archiveProduct(routeParam(request, "id"));
    response.json({
      success: true,
      data: null,
      message: "Product archived.",
    });
  } catch (error) {
    sendProductError(response, error, "Product could not be archived.");
  }
});

router.post("/products/:id/stock-adjustments", ...admin, async (request, response) => {
  try {
    const principal = request.cloudPrincipal;
    if (!principal) {
      throw new ProductError("UNAUTHORIZED", "A Cloud administrator session is required.", 401);
    }
    response.status(201).json({
      success: true,
      data: await adjustProductStock(principal, routeParam(request, "id"), request.body),
      message: "Stock adjustment recorded.",
    });
  } catch (error) {
    sendProductError(response, error, "Stock adjustment could not be recorded.");
  }
});

router.get("/products/:id/price-history", ...admin, async (request, response) => {
  try {
    response.json({
      success: true,
      data: await getProductPriceHistory(routeParam(request, "id")),
      message: "Product price history loaded.",
    });
  } catch (error) {
    sendProductError(response, error, "Product price history is unavailable.");
  }
});

router.get("/products/:id/stock-history", ...admin, async (request, response) => {
  try {
    response.json({
      success: true,
      data: await getProductInventoryHistory(routeParam(request, "id")),
      message: "Product stock history loaded.",
    });
  } catch (error) {
    sendProductError(response, error, "Product stock history is unavailable.");
  }
});

router.get("/sync/products", requireLocalCloudSharedSecret, async (request, response) => {
  const rawCursor = request.query.after;
  if (typeof rawCursor !== "string" || !/^\d{1,20}$/.test(rawCursor)) {
    response.status(400).json({
      status: "error",
      code: "INVALID_PRODUCT_CURSOR",
      message: "A non-negative product synchronization cursor is required.",
      data: null,
      meta: {},
    });
    return;
  }
  try {
    response.json({
      status: "success",
      message: "Product catalog changes loaded.",
      data: await getProductsForLocalSync(BigInt(rawCursor)),
      meta: {},
    });
  } catch (error) {
    sendProductError(response, error, "Product synchronization is unavailable.");
  }
});

export default router;
