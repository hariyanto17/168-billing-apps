declare module 'qrcode' {
    interface QRCodeToBufferOptions {
        errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
        type?: 'buffer';
        width?: number;
        margin?: number;
        scale?: number;
        color?: {
            dark?: string;
            light?: string;
        };
    }

    export function toBuffer(text: string, options?: QRCodeToBufferOptions): Promise<Buffer>;
    export function toDataURL(text: string, options?: QRCodeToBufferOptions): Promise<string>;
}

declare module 'jimp' {
    interface Image {
        bitmap: {
            width: number;
            height: number;
            data: Buffer;
        };
        resize(w: number, h: number): Image;
        composite(image: Image, x: number, y: number): Image;
        writeAsync(path: string): Promise<void>;
    }

    function read(pathOrBuffer: string | Buffer): Promise<Image>;

    namespace Jimp {
        const read: typeof read;
    }

    export default Jimp;
}