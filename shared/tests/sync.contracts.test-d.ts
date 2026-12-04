import type {
  BranchId,
  ConfigurationRelease,
  ConfigurationReleaseId,
  DeviceId,
  EventId,
  GlobalUserId,
  OrganizationId,
  SyncApiResponse,
  SyncEvent,
  TransactionId,
} from "../types";

declare const organizationId: OrganizationId;
declare const branchId: BranchId;
declare const deviceId: DeviceId;
declare const eventId: EventId;
declare const transactionId: TransactionId;
declare const releaseId: ConfigurationReleaseId;
declare const userId: GlobalUserId;

const event: SyncEvent<{ transactionId: TransactionId }> = {
  eventId,
  organizationId,
  branchId,
  deviceId,
  sequence: 1,
  eventType: "transaction.completed",
  schemaVersion: 1,
  aggregateId: transactionId,
  aggregateVersion: 1,
  occurredAt: "2026-12-03T00:00:00.000Z",
  payload: { transactionId },
};

const release: ConfigurationRelease<{ pricingTiers: readonly number[] }> = {
  releaseId,
  organizationId,
  branchId,
  version: 1,
  schemaVersion: 1,
  payloadSha256: "0".repeat(64),
  signature: "signature",
  publishedAt: "2026-12-03T00:00:00.000Z",
  configuration: { pricingTiers: [45000] },
};

const response: SyncApiResponse<typeof release> = {
  status: "success",
  message: "Configuration synchronized",
  data: release,
  meta: {},
};

// @ts-expect-error IDs from different domains are not interchangeable.
const invalidBranchId: BranchId = organizationId;

void [event, response, invalidBranchId, userId];
