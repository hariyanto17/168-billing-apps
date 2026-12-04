import { Server } from "socket.io";
import { RelayData } from "@shared-types/common";
import { BUSINESS_TIMEZONE } from "../config/constants";
import {
  cancelBillingSession,
  getRecoverableBillingSessions,
  RecoverableBillingSession,
} from "./billingPersistence";
import { logger } from "./logger";
import { sendRelay } from "./relayHardware";
import { scheduleRelayTimeout, handleRelayTimeout } from "./relayTimeout";
import {
  getRelayState,
  resetRelay,
  updateRelayState,
} from "./relayState";
import { saveStateToFile } from "./relayStatePersistence";

type RecoverableRelay = Omit<RelayData, "timer"> & {
  billingSessionId: string;
};

export type BillingRecoveryAction = "cancel_starting" | "stop" | "restore";

export const getBillingRecoveryAction = (
  session: Pick<RecoverableBillingSession, "status" | "scheduled_end_at">,
  nowMs: number
): BillingRecoveryAction => {
  if (session.status === "starting") return "cancel_starting";
  if (session.status === "stopping") return "stop";
  if (
    session.scheduled_end_at &&
    new Date(session.scheduled_end_at).getTime() <= nowMs
  ) {
    return "stop";
  }
  return "restore";
};

const toRelayData = (
  session: RecoverableBillingSession,
  endTime: Date | null
): RecoverableRelay => {
  const snapshot = session.pricing_snapshot;
  if (
    !snapshot ||
    !Array.isArray(snapshot.pricingTiers) ||
    !Array.isArray(snapshot.promos)
  ) {
    throw new Error(
      `Billing session ${session.id} has an invalid pricing snapshot.`
    );
  }

  return {
    billingSessionId: session.id,
    on: true,
    endTime,
    startTime: new Date(session.started_at),
    pricingTiers: snapshot.pricingTiers,
    promos: snapshot.promos,
    customerName: session.customer_name,
    tableId: session.table_id,
    relay: session.relay_number,
    location: session.location,
    promoId: snapshot.selectedPromoId ?? undefined,
    selectedPromoId: snapshot.selectedPromoId,
    paymentType: session.payment_type,
    paymentOption: session.payment_option,
    cashierName: session.cashier_name,
    billingTimezone:
      typeof session.billing_rule_snapshot.businessTimezone === "string"
        ? session.billing_rule_snapshot.businessTimezone
        : BUSINESS_TIMEZONE,
  };
};

const sendRelayWithRetries = async (
  relayNumber: number,
  on: boolean,
  send = sendRelay
): Promise<void> => {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await send(relayNumber, on);
      return;
    } catch (error) {
      lastError = error;
      logger.error(
        `[Recovery] Hardware attempt ${attempt}/3 failed for relay ${relayNumber}:`,
        error
      );
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  }

  const reason =
    lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(
    `Could not ${on ? "restore" : "stop"} relay ${relayNumber} during billing recovery: ${reason}`
  );
};

export interface BillingRecoveryDependencies {
  getSessions: typeof getRecoverableBillingSessions;
  cancelSession: typeof cancelBillingSession;
  sendRelay: typeof sendRelay;
  handleTimeout: typeof handleRelayTimeout;
  scheduleTimeout: typeof scheduleRelayTimeout;
  saveState: typeof saveStateToFile;
}

const defaultDependencies: BillingRecoveryDependencies = {
  getSessions: getRecoverableBillingSessions,
  cancelSession: cancelBillingSession,
  sendRelay,
  handleTimeout: handleRelayTimeout,
  scheduleTimeout: scheduleRelayTimeout,
  saveState: saveStateToFile,
};

export const recoverBillingSessions = async (
  broadcastFn: () => void,
  io: Server,
  now = new Date(),
  dependencies: Partial<BillingRecoveryDependencies> = {}
): Promise<void> => {
  const deps = { ...defaultDependencies, ...dependencies };
  const sessions = await deps.getSessions();
  const activeTableIds = new Set(sessions.map((session) => session.table_id));

  for (const [tableId, relay] of Object.entries(getRelayState())) {
    if (!relay.on || activeTableIds.has(tableId)) continue;
    await sendRelayWithRetries(relay.relay, false, deps.sendRelay);
    resetRelay(tableId);
  }

  for (const session of sessions) {
    const action = getBillingRecoveryAction(session, now.getTime());
    if (action === "cancel_starting") {
      const relay = toRelayData(session, session.scheduled_end_at);
      updateRelayState(session.table_id, relay);
      await sendRelayWithRetries(session.relay_number, false, deps.sendRelay);
      await deps.cancelSession(
        relay,
        "Backend restarted before the billing session became active."
      );
      resetRelay(session.table_id);
      continue;
    }

    const deadline = session.scheduled_end_at
      ? new Date(session.scheduled_end_at)
      : null;
    const mustStop = action === "stop";
    const relay = toRelayData(
      session,
      mustStop ? now : deadline
    );
    updateRelayState(session.table_id, relay);

    if (mustStop) {
      await deps.handleTimeout(session.table_id, broadcastFn, io);
      continue;
    }

    await sendRelayWithRetries(session.relay_number, true, deps.sendRelay);
    if (deadline) {
      deps.scheduleTimeout(
        session.table_id,
        deadline.getTime(),
        broadcastFn,
        io
      );
    }
  }

  deps.saveState();
  broadcastFn();
};
