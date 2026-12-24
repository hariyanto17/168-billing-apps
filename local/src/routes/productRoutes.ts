import { Request, Response, Router } from "express";
import {
  requireLocalAuth,
  requireLocalPermission,
} from "../middleware/auth";
import {
  ProductSaleError,
  changeLocalProductSalePaymentMethod,
  createTableCafeOrder,
  createLocalProductSale,
  getLocalProductOpenBills,
  getLocalProductSales,
  getLocalProducts,
  payLocalProductSale,
} from "../services/productSales";
import {
  printProductSalePreview,
  printProductSaleReceipt,
} from "../services/productSaleReceipt";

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
      if (result.created && result.sale.payments.length > 0) {
        printProductSaleReceipt(result.sale);
      }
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

router.post(
  "/product-sales/cafe-order",
  requireLocalAuth,
  requireLocalPermission("relay:control"),
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal) {
        throw new ProductSaleError("UNAUTHORIZED", "A Local session is required.", 401);
      }
      const result = await createTableCafeOrder(principal, request.body);
      if (result.created && result.sale.payments.length > 0) {
        printProductSaleReceipt(result.sale);
      }
      response.status(result.created ? 201 : 200).json({
        status: "success",
        message: "Cafe order added to the active table bill.",
        data: result.sale,
        meta: {},
      });
    } catch (error) {
      sendProductError(response, error, "Cafe order could not be added.");
    }
  }
);

router.get(
  "/product-sales/open-bills",
  requireLocalAuth,
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal) {
        throw new ProductSaleError("UNAUTHORIZED", "A Local session is required.", 401);
      }
      response.json({
        status: "success",
        message: "Open product bills loaded.",
        data: await getLocalProductOpenBills(principal),
        meta: {},
      });
    } catch (error) {
      sendProductError(response, error, "Open product bills are unavailable.");
    }
  }
);

router.post(
  "/product-sales/:saleId/print-preview",
  requireLocalAuth,
  requireLocalPermission("transaction:resolve"),
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal) {
        throw new ProductSaleError("UNAUTHORIZED", "A Local session is required.", 401);
      }
      const saleId = Array.isArray(request.params.saleId)
        ? request.params.saleId[0] ?? ""
        : request.params.saleId;
      const [sale] = await getLocalProductOpenBills(principal, saleId);
      if (!sale) {
        throw new ProductSaleError(
          "PRODUCT_BILL_NOT_FOUND",
          "Open product bill was not found.",
          404
        );
      }
      await printProductSalePreview(sale);
      response.json({
        status: "success",
        message: "Temporary product bill printed.",
        data: { id: sale.id },
        meta: {},
      });
    } catch (error) {
      sendProductError(response, error, "Temporary product bill could not be printed.");
    }
  }
);

router.post(
  "/product-sales/:saleId/payment",
  requireLocalAuth,
  requireLocalPermission("relay:control"),
  async (request: Request, response: Response) => {
    try {
      const principal = request.localPrincipal;
      if (!principal) {
        throw new ProductSaleError("UNAUTHORIZED", "A Local session is required.", 401);
      }
      const paymentType = request.body?.paymentType;
      if (paymentType !== "tunai" && paymentType !== "transfer") {
        throw new ProductSaleError(
          "INVALID_PRODUCT_PAYMENT",
          "Payment type must be tunai or transfer.",
          400
        );
      }
      const saleId = request.params.saleId;
      const result = await payLocalProductSale(
        principal,
        Array.isArray(saleId) ? saleId[0] ?? "" : saleId,
        paymentType
      );
      if (result.paid) printProductSaleReceipt(result.sale);
      response.json({
        status: "success",
        message: "Product bill paid.",
        data: result.sale,
        meta: {},
      });
    } catch (error) {
      sendProductError(response, error, "Product bill could not be paid.");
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
