import { Promo } from "./promo";
import { PricingTier } from "./pricingTier";

declare const uuidBrand: unique symbol;

export type UUID<TKind extends string = string> = string & {
  readonly [uuidBrand]: TKind;
};
export type OrganizationId = UUID<"organization">;
export type BranchId = UUID<"branch">;
export type DeviceId = UUID<"device">;
export type SyncNodeId = UUID<"sync-node">;
export type GlobalUserId = UUID<"global-user">;
export type BillingSessionId = UUID<"billing-session">;
export type TransactionId = UUID<"transaction">;
export type EventId = UUID<"event">;
export type ConfigurationReleaseId = UUID<"configuration-release">;

export interface SyncEvent<TPayload = unknown> {
  eventId: EventId;
  organizationId: OrganizationId;
  branchId: BranchId;
  deviceId: DeviceId;
  sequence: number;
  eventType: string;
  schemaVersion: number;
  aggregateId: UUID;
  aggregateVersion: number;
  occurredAt: string;
  payload: TPayload;
}

export interface UserBranchGrant {
  globalUserId: GlobalUserId;
  branchId: BranchId;
  role: "admin" | "employee";
  permissions: readonly string[];
  revision: number;
  authEpoch: number;
  validFrom: string;
  offlineValidUntil: string;
  signature: string;
}

export interface ConfigurationRelease<TConfiguration = unknown> {
  releaseId: ConfigurationReleaseId;
  organizationId: OrganizationId;
  branchId: BranchId;
  version: number;
  schemaVersion: number;
  payloadSha256: string;
  signature: string;
  publishedAt: string;
  configuration: TConfiguration;
}

export interface BillingConfiguration {
  pricingTiers: PricingTier[];
  promos: Promo[];
  tables?: BillingTable[];
}

export interface BillingTable {
  id: string;
  name: string;
  switch: number;
  pricingTiers?: PricingTier[];
}

export interface SyncApiEnvelope<TData, TMeta = Record<string, string>> {
  status: "success";
  message: string;
  data: TData;
  meta: TMeta;
}

export interface SyncApiErrorEnvelope<TMeta = Record<string, string>> {
  status: "error";
  message: string;
  data: null;
  meta: TMeta;
  code: string;
}

export type SyncApiResponse<TData, TMeta = Record<string, string>> =
  | SyncApiEnvelope<TData, TMeta>
  | SyncApiErrorEnvelope<TMeta>;
