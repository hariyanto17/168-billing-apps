import { getRelayState, withRelayLocks } from "./relayState";
import { sendRelay } from "./relayHardware";
import { logger } from "./logger";

const WARNING_WINDOW_MS = 10 * 60 * 1000;
const FLASH_INTERVAL_MS = 500;

type FlashState = {
  sessionKey: string
  relay: number
  physicalOn: boolean
  turnedOffAt: number | null
  completed: boolean
}

type RelayWarningFlasherDependencies = {
  getRelayState: typeof getRelayState
  sendRelay: typeof sendRelay
  withRelayLocks: typeof withRelayLocks
  now: () => number
  setInterval: typeof setInterval
  clearInterval: typeof clearInterval
}

const defaultDependencies: RelayWarningFlasherDependencies = {
  getRelayState,
  sendRelay,
  withRelayLocks,
  now: Date.now,
  setInterval,
  clearInterval,
}

const getSessionKey = (relay: {
  billingSessionId?: string
  startTime: Date
}): string =>
  relay.billingSessionId ?? `${relay.startTime.getTime()}`

const getRemainingMs = (
  endTime: Date | null | undefined,
  now: number
): number | null => {
  if (!endTime) return null
  const endTimeMs =
    endTime instanceof Date ? endTime.getTime() : new Date(endTime).getTime()
  return Number.isFinite(endTimeMs) ? endTimeMs - now : null
}

export const createRelayWarningFlasher = (
  dependencies: Partial<RelayWarningFlasherDependencies> = {}
) => {
  const deps = { ...defaultDependencies, ...dependencies }
  const flashStates = new Map<string, FlashState>()
  const warnedSessions = new Set<string>()
  let interval: ReturnType<typeof setInterval> | null = null
  let activeTick: Promise<void> | null = null
  const getWarningSessionKey = (tableId: string, sessionKey: string) =>
    `${tableId}:${sessionKey}`

  const runTick = async (): Promise<void> => {
    const state = deps.getRelayState()
    const now = deps.now()

    for (const [tableId, relayState] of Object.entries(state)) {
      const tracked = flashStates.get(tableId)
      if (!relayState?.on) {
        flashStates.delete(tableId)
        if (tracked) {
          warnedSessions.delete(getWarningSessionKey(tableId, tracked.sessionKey))
        }
        continue
      }

      const sessionKey = getSessionKey(relayState)
      if (tracked && tracked.sessionKey !== sessionKey) {
        flashStates.delete(tableId)
        warnedSessions.delete(getWarningSessionKey(tableId, tracked.sessionKey))
      }

      const activeFlash = flashStates.get(tableId)
      const warningSessionKey = getWarningSessionKey(tableId, sessionKey)
      const remainingMs = getRemainingMs(relayState.endTime, now)
      const shouldFlash =
        remainingMs !== null &&
        remainingMs > 0 &&
        remainingMs <= WARNING_WINDOW_MS

      if (!shouldFlash) {
        if (activeFlash?.physicalOn === false) {
          try {
            await deps.withRelayLocks([tableId], async () => {
              const current = deps.getRelayState()[tableId]
              if (
                current?.on &&
                getSessionKey(current) === activeFlash.sessionKey
              ) {
                await deps.sendRelay(activeFlash.relay, true)
                activeFlash.physicalOn = true
                activeFlash.completed = true
                warnedSessions.add(
                  getWarningSessionKey(tableId, activeFlash.sessionKey)
                )
              }
            })
          } catch (error) {
            logger.error(
              `[Relay warning] Could not restore relay ${activeFlash.relay} for ${tableId}:`,
              error
            )
            continue
          }
        }
        if (!activeFlash?.completed) flashStates.delete(tableId)
        continue
      }

      if (warnedSessions.has(warningSessionKey)) continue

      const flashState =
        activeFlash ??
        ({
          sessionKey,
          relay: relayState.relay,
          physicalOn: true,
          turnedOffAt: null,
          completed: false,
        } satisfies FlashState)
      if (!activeFlash) flashStates.set(tableId, flashState)

      if (flashState.completed) continue
      const desiredPhysicalState = flashState.physicalOn
        ? false
        : flashState.turnedOffAt !== null &&
            now - flashState.turnedOffAt >= FLASH_INTERVAL_MS

      if (desiredPhysicalState === flashState.physicalOn) continue

      try {
        await deps.withRelayLocks([tableId], async () => {
          const current = deps.getRelayState()[tableId]
          const currentRemaining = getRemainingMs(current?.endTime, deps.now())
          if (
            !current?.on ||
            getSessionKey(current) !== flashState.sessionKey ||
            currentRemaining === null ||
            currentRemaining <= 0 ||
            currentRemaining > WARNING_WINDOW_MS
          ) {
            flashStates.delete(tableId)
            return
          }
          await deps.sendRelay(flashState.relay, desiredPhysicalState)
          flashState.physicalOn = desiredPhysicalState
          if (desiredPhysicalState) {
            flashState.turnedOffAt = null
            flashState.completed = true
            warnedSessions.add(warningSessionKey)
          } else {
            flashState.turnedOffAt = deps.now()
          }
        })
      } catch (error) {
        logger.error(
          `[Relay warning] Could not blink relay ${flashState.relay} for ${tableId}:`,
          error
        )
      }
    }

    for (const tableId of flashStates.keys()) {
      if (!state[tableId]) flashStates.delete(tableId)
    }
  }

  const tick = (): Promise<void> => {
    if (activeTick) return activeTick
    activeTick = runTick().finally(() => {
      activeTick = null
    })
    return activeTick
  }

  return {
    start: (): void => {
      if (interval) return
      interval = deps.setInterval(() => void tick(), FLASH_INTERVAL_MS)
      void tick()
    },
    tick,
    stop: async (): Promise<void> => {
      if (interval) deps.clearInterval(interval)
      interval = null
      await tick()
      for (const [tableId, flashState] of flashStates) {
        if (flashState.physicalOn) continue
        try {
          await deps.withRelayLocks([tableId], async () => {
            const current = deps.getRelayState()[tableId]
            if (
              current?.on &&
              getSessionKey(current) === flashState.sessionKey
            ) {
              await deps.sendRelay(flashState.relay, true)
            }
          })
        } catch (error) {
          logger.error(
            `[Relay warning] Could not restore relay ${flashState.relay} during shutdown:`,
            error
          )
        }
      }
      flashStates.clear()
      warnedSessions.clear()
    },
  }
}
