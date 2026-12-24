import { Request, Response, Router } from "express";
import { RELAY_COUNT } from "../config/constants";
import { requireLocalAuth } from "../middleware/auth";
import { getActiveConfiguration } from "../services/configurationSync";
import { getRelayState } from "../services/relayState";

const router = Router();

router.get(
  "/tables",
  requireLocalAuth,
  async (_request: Request, response: Response) => {
    try {
      const activeConfiguration = await getActiveConfiguration();
      const existingTables = new Map(
        Object.values(getRelayState())
          .filter(
            (relay) =>
              Number.isSafeInteger(relay.relay) &&
              relay.relay > 0 &&
              relay.relay <= RELAY_COUNT
          )
          .map((relay) => [relay.relay, relay])
      );
      const configuredTables = activeConfiguration?.configuration.tables;
      const tables = configuredTables
        ? configuredTables.map((table) => {
            const relay = existingTables.get(table.switch);
            return {
              id: relay?.tableId ?? table.id,
              name: table.name,
              switch: table.switch,
              createdAt: activeConfiguration.activatedAt,
              updatedAt: activeConfiguration.activatedAt,
              pricingTiers:
                table.pricingTiers ??
                activeConfiguration.configuration.pricingTiers,
              isActive: relay?.on ?? false,
              customerName: relay?.customerName ?? null,
              paymentOption:
                relay?.paymentOption === "now" ||
                relay?.paymentOption === "later"
                  ? relay.paymentOption
                  : null,
            };
          })
        : Array.from({ length: RELAY_COUNT }, (_, index) => {
            const relayNumber = index + 1;
            const relay = existingTables.get(relayNumber);
            return {
              id: relay?.tableId ?? `table-${relayNumber}`,
              name: `Meja ${relayNumber}`,
              switch: relayNumber,
              createdAt: activeConfiguration?.activatedAt ?? "",
              updatedAt: activeConfiguration?.activatedAt ?? "",
              pricingTiers:
                activeConfiguration?.configuration.pricingTiers ?? [],
              isActive: relay?.on ?? false,
              customerName: relay?.customerName ?? null,
              paymentOption:
                relay?.paymentOption === "now" ||
                relay?.paymentOption === "later"
                  ? relay.paymentOption
                  : null,
            };
          });
      response.json({
        status: "success",
        message: "Local billiard tables loaded.",
        data: tables,
        meta: {},
      });
    } catch (error) {
      console.error(
        `[Tables] Local query failed (${error instanceof Error ? error.name : "unknown"}).`
      );
      response.status(503).json({
        status: "error",
        code: "TABLES_UNAVAILABLE",
        message: "Local billiard tables are unavailable.",
        data: null,
        meta: {},
      });
    }
  }
);

export default router;
