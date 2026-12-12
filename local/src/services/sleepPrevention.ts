import { ChildProcess, spawn } from "node:child_process";
import { logger } from "./logger";

interface SleepPreventionDependencies {
  platform: NodeJS.Platform;
  pid: number;
  spawn: typeof spawn;
}

const getWindowsPowerShellScript = (pid: number): string =>
  [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -TypeDefinition @'",
    "using System.Runtime.InteropServices;",
    "public static class LocalSleepPrevention {",
    "  [DllImport(\"kernel32.dll\", SetLastError = true)]",
    "  public static extern uint SetThreadExecutionState(uint esFlags);",
    "}",
    "'@",
    "$result = [LocalSleepPrevention]::SetThreadExecutionState([uint32]0x80000001)",
    "if ($result -eq 0 -and [Runtime.InteropServices.Marshal]::GetLastWin32Error() -ne 0) { exit 1 }",
    `$parent = [System.Diagnostics.Process]::GetProcessById(${pid})`,
    "$parent.WaitForExit()",
  ].join("\n");

export const createSleepPreventionController = (
  dependencies: Partial<SleepPreventionDependencies> = {}
) => {
  const platform = dependencies.platform ?? process.platform;
  const pid = dependencies.pid ?? process.pid;
  const spawnProcess = dependencies.spawn ?? spawn;
  let assertionProcess: ChildProcess | null = null;
  let active = false;
  let failureLogged = false;
  let unsupportedLogged = false;

  const setActive = (hasActiveSession: boolean): void => {
    active = hasActiveSession;
    if (!active) {
      failureLogged = false;
      unsupportedLogged = false;
      const currentProcess = assertionProcess;
      assertionProcess = null;
      currentProcess?.kill();
      return;
    }

    if (platform !== "darwin" && platform !== "win32") {
      if (!unsupportedLogged) {
        logger.warn(
          `[Power] Active Local sessions cannot prevent sleep on ${platform}; supported platforms are macOS and Windows.`
        );
        unsupportedLogged = true;
      }
      return;
    }
    if (assertionProcess || failureLogged) return;

    try {
      const command =
        platform === "darwin"
          ? {
              file: "/usr/bin/caffeinate",
              args: ["-i", "-w", String(pid)],
            }
          : {
              file: "powershell.exe",
              args: [
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                getWindowsPowerShellScript(pid),
              ],
            };
      const child = spawnProcess(command.file, command.args, {
        stdio: "ignore",
      });
      assertionProcess = child;
      child.once("error", (error) => {
        if (assertionProcess !== child) return;
        assertionProcess = null;
        failureLogged = true;
        logger.error("[Power] Could not prevent system sleep:", error);
      });
      child.once("exit", (code, signal) => {
        if (assertionProcess !== child) return;
        assertionProcess = null;
        if (active) {
          failureLogged = true;
          logger.error(
            `[Power] Sleep prevention stopped unexpectedly (code ${code}, signal ${signal}).`
          );
        }
      });
    } catch (error) {
      failureLogged = true;
      logger.error("[Power] Could not start sleep prevention:", error);
    }
  };

  return {
    setActive,
    stop: () => setActive(false),
  };
};
