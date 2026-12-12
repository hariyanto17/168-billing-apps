export type SerialPortDescriptor = {
  path: string;
  vendorId?: string;
  productId?: string;
  pnpId?: string;
};

const isUsbSerialPort = (port: SerialPortDescriptor): boolean =>
  Boolean(port.vendorId && port.productId) ||
  /VID_[0-9A-F]{4}/i.test(port.pnpId ?? "") ||
  /^\/dev\/(?:cu|tty)\.(?:usb|wchusbserial)/i.test(port.path) ||
  /^\/dev\/tty(?:USB|ACM)\d+$/i.test(port.path);

export const getArduinoPortCandidates = (
  configuredPort: string,
  ports: readonly SerialPortDescriptor[]
): string[] => {
  const configured = configuredPort.trim();
  if (configured && configured.toLowerCase() !== "auto") {
    return [configured];
  }

  const usbPaths = ports
    .filter(isUsbSerialPort)
    .map(({ path }) =>
      /^\/dev\/tty\.(?:usb|wchusbserial)/i.test(path)
        ? path.replace(/^\/dev\/tty\./i, "/dev/cu.")
        : path
    )
    .filter(Boolean);

  return [...new Set(usbPaths)];
};
