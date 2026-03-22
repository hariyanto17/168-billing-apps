declare module "qrcode-terminal" {
    interface QRCodeOptions {
        small?: boolean;
        width?: number;
    }

    function generate(text: string, options?: QRCodeOptions): void;
    function generate(text: string, callback: (qrcode: string) => void, options?: QRCodeOptions): void;

    export = { generate };
}
