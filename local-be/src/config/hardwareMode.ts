export const isHardwareDisabled = (
  environment: {
    NODE_ENV?: string;
    DISABLE_HARDWARE?: string;
  } = process.env
): boolean =>
  environment.NODE_ENV === "development" &&
  environment.DISABLE_HARDWARE === "true";
