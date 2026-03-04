declare module 'escpos-usb' {
  import { EventEmitter } from 'events';

  // This is a placeholder for the device object from the 'usb' package.
  // Using 'any' for simplicity to avoid adding a dependency on '@types/usb'.
  type USBDevice = any;

  class USB extends EventEmitter {
    constructor(vidOrDevice?: number | string | USBDevice, pid?: number | string);
    open(callback?: (error?: Error) => void): this;
    close(callback?: (err?: Error) => void, timeout?: number): this;
    write(data: Buffer, callback?: (error?: Error) => void): this;
    static findPrinter(): USBDevice[];
    static getDevice(vid?: number | string, pid?: number | string): any;
    
  }
  export = USB;
}
