import { Request, Response, Router } from "express";
import {
  requireLocalAuth,
  requireLocalPermission,
} from "../middleware/auth";
import {
  ProductSaleError,
  changeLocalProductSalePaymentMethod,
  createLocalProductSale,
  getLocalProductSales,
  getLocalProducts,
} from "../services/productSales";
import { printProductSaleReceipt } from "../services/productSaleReceipt";

const router = Router();

const sendProductError = (
  response: Response,
  error: unknown,
  fallback: string
): void => {
  const productError =
    error instanceof ProductSaleError
      ? error
      : new ProductSaleError("PRODUCT_SALE_UNAVAILABLE", fallback, 503);
  if (!(error instanceof ProductSaleError)) {
    console.error(
      `[Product sales] Request failed (${error instanceof Error ? error.name : "unknown"}).`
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

const parseDateQuery = (
  value: unknown,
  endExclusive: boolean
): Date | undefined => {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > 64) {
    throw new ProductSaleError("INVALID_DATE_RANGE", "A report date is invalid.", 400);
  }
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(dateOnly ? `${value}T00:00:00.000Z` : value);
  if (!Number.isFinite(date.getTime())) {
    throw new ProductSaleError("INVALID_DATE_RANGE", "A report date is invalid.", 400);
  }
  if (dateOnly && endExclusive) date.setUTCDate(date.getUTCDate() + 1);
  return date;
};

router.get("/products", requireLocalAuth, async (_request, response) => {
  try {
    response.json({
      status: "success",
      message: "Local products loaded.",
      data: await getLocalProducts(),
      meta: {},
    });
  } catch (error) {
    sendProductError(response, error, "Products are unavailable.");
  }
});

router.post(
  "/product-sales",
  requireLocalAuth,
  requireLocalPermission("relay:control"),
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal) {
        throw new ProductSaleError("UNAUTHORIZED", "A Local session is required.", 401);
      }
      const result = await createLocalProductSale(principal, request.body);
      if (result.created) printProductSaleReceipt(result.sale);
      response.status(result.created ? 201 : 200).json({
        status: "success",
        message: "Product sale completed.",
        data: result.sale,
        meta: {},
      });
    } catch (error) {
      sendProductError(response, error, "Product sale could not be completed.");
    }
  }
);

router.patch(
  "/product-sales/:saleId/payment-method",
  requireLocalAuth,
  requireLocalPermission("transaction:resolve"),
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal) {
        throw new ProductSaleError("UNAUTHORIZED", "A Local session is required.", 401);
      }
      if (request.body?.paymentType !== "tunai") {
        throw new ProductSaleError(
          "INVALID_PAYMENT_TYPE",
          "The correction target must be tunai.",
          400
        );
      }
      const saleId = request.params.saleId;
      const sale = await changeLocalProductSalePaymentMethod(
        principal,
        Array.isArray(saleId) ? saleId[0] ?? "" : saleId
      );
      response.json({
        status: "success",
        message: "Product sale payment method changed to tunai.",
        data: sale,
        meta: {},
      });
    } catch (error) {
      sendProductError(response, error, "Product sale payment method could not be changed.");
    }
  }
);

router.get("/product-sales", requireLocalAuth, async (request, response) => {
  try {
    const principal = request.localPrincipal;
    if (!principal) {
      throw new ProductSaleError("UNAUTHORIZED", "A Local session is required.", 401);
    }
    const from = parseDateQuery(request.query.startDate, false);
    const to = parseDateQuery(request.query.endDate, true);
    if (from && to && to <= from) {
      throw new ProductSaleError(
        "INVALID_DATE_RANGE",
        "The report end date must be after its start date.",
        400
      );
    }
    if (from && to && to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
      throw new ProductSaleError(
        "INVALID_DATE_RANGE",
        "The product sales report range cannot exceed 366 days.",
        400
      );
    }
    response.json({
      status: "success",
      message: "Local product sales loaded.",
      data: await getLocalProductSales(from, to, principal.name),
      meta: {},
    });
  } catch (error) {
    sendProductError(response, error, "Product sales are unavailable.");
  }
});

export default router;
