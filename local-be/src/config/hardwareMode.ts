export const isHardwareDisabled = (
  environment: {
    NODE_ENV?: string;
    DISABLE_HARDWARE?: string;
  } = process.env
): boolean =>
  environment.NODE_ENV === "development" &&
  environment.DISABLE_HARDWARE === "true";

export const isPrinterDisabled = (
  environment: {
    NODE_ENV?: string;
    ENABLE_PRINTER_IN_DEVELOPMENT?: string;
  } = process.env
): boolean =>
  environment.NODE_ENV === "development" &&
  environment.ENABLE_PRINTER_IN_DEVELOPMENT !== "true";
