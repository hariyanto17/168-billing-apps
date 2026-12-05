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
              relay.location === "vip2" &&
              Number.isSafeInteger(relay.relay) &&
              relay.relay > 0 &&
              relay.relay <= RELAY_COUNT
          )
          .map((relay) => [relay.relay, relay])
      );
      const configuredTables = activeConfiguration?.configuration.tables;
      const tables = configuredTables
        ? configuredTables.map((table) => ({
            id: existingTables.get(table.switch)?.tableId ?? table.id,
            name: table.name,
            switch: table.switch,
            type: "vip2",
            createdAt: activeConfiguration.activatedAt,
            updatedAt: activeConfiguration.activatedAt,
            pricingTiers:
              table.pricingTiers ??
              activeConfiguration.configuration.pricingTiers,
          }))
        : Array.from({ length: RELAY_COUNT }, (_, index) => {
            const relayNumber = index + 1;
            const relay = existingTables.get(relayNumber);
            return {
              id: relay?.tableId ?? `vip2-${relayNumber}`,
              name: `Meja ${relayNumber}`,
              switch: relayNumber,
              type: "vip2",
              createdAt: activeConfiguration?.activatedAt ?? "",
              updatedAt: activeConfiguration?.activatedAt ?? "",
              pricingTiers:
                activeConfiguration?.configuration.pricingTiers ?? [],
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
