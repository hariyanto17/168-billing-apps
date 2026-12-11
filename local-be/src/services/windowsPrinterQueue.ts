import { spawn } from "child_process";

const printScript = String.raw`
$ErrorActionPreference = 'Stop'
try {
  $request = [Console]::In.ReadToEnd() | ConvertFrom-Json
  Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class RawQueuePrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  private struct DOC_INFO_1 {
    public string pDocName;
    public string pOutputFile;
    public string pDataType;
  }

  [DllImport("winspool.drv", SetLastError = true, CharSet = CharSet.Unicode)]
  private static extern bool OpenPrinter(string name, out IntPtr printer, IntPtr defaults);
  [DllImport("winspool.drv", SetLastError = true, CharSet = CharSet.Unicode)]
  private static extern int StartDocPrinter(IntPtr printer, int level, ref DOC_INFO_1 info);
  [DllImport("winspool.drv", SetLastError = true)]
  private static extern bool StartPagePrinter(IntPtr printer);
  [DllImport("winspool.drv", SetLastError = true)]
  private static extern bool WritePrinter(IntPtr printer, byte[] data, uint length, out uint written);
  [DllImport("winspool.drv", SetLastError = true)]
  private static extern bool EndPagePrinter(IntPtr printer);
  [DllImport("winspool.drv", SetLastError = true)]
  private static extern bool EndDocPrinter(IntPtr printer);
  [DllImport("winspool.drv", SetLastError = true)]
  private static extern bool ClosePrinter(IntPtr printer);

  private static void Check(bool success) {
    if (!success) throw new Win32Exception(Marshal.GetLastWin32Error());
  }

  public static void Print(string name, byte[] data) {
    IntPtr printer;
    Check(OpenPrinter(name, out printer, IntPtr.Zero));
    try {
      DOC_INFO_1 info = new DOC_INFO_1 {
        pDocName = "Alvaro Billiard Receipt",
        pOutputFile = null,
        pDataType = "RAW"
      };
      if (StartDocPrinter(printer, 1, ref info) == 0)
        throw new Win32Exception(Marshal.GetLastWin32Error());
      try {
        Check(StartPagePrinter(printer));
        uint written;
        Check(WritePrinter(printer, data, (uint)data.Length, out written));
        if (written != data.Length) throw new Exception("Windows spooler wrote an incomplete receipt.");
        Check(EndPagePrinter(printer));
      } finally {
        Check(EndDocPrinter(printer));
      }
    } finally {
      ClosePrinter(printer);
    }
  }
}
'@
  $bytes = [Convert]::FromBase64String($request.data)
  [RawQueuePrinter]::Print($request.printerName, $bytes)
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
`;

const getWindowsPrinterName = (): string =>
  process.env.WINDOWS_PRINTER_NAME?.trim() || "EPSON TM-T82 Receipt";

export class WindowsPrinterQueue {
  private writeError: Error | null = null;

  open(callback?: (error?: Error | null) => void): this {
    callback?.();
    return this;
  }

  write(data: Buffer, callback?: (error?: Error | null) => void): this {
    const encodedScript = Buffer.from(printScript, "utf16le").toString("base64");
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-EncodedCommand", encodedScript],
      { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] }
    );
    let stderr = "";
    let settled = false;
    const complete = (error?: Error): void => {
      if (settled) return;
      settled = true;
      this.writeError = error ?? null;
      callback?.(error);
    };

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.stdin.on("error", (error) => complete(error));
    child.on("error", (error) => complete(error));
    child.on("close", (code) => {
      if (code === 0) {
        complete();
      } else {
        complete(
          new Error(
            `Windows printer queue failed${stderr.trim() ? `: ${stderr.trim().slice(0, 500)}` : ` (exit ${code})`}`
          )
        );
      }
    });
    child.stdin.end(
      JSON.stringify({
        printerName: getWindowsPrinterName(),
        data: data.toString("base64"),
      }),
      "utf8"
    );
    return this;
  }

  close(callback?: (error?: Error | null) => void): this {
    const error = this.writeError;
    this.writeError = null;
    callback?.(error);
    return this;
  }
}

export const windowsPrinterName = getWindowsPrinterName;
