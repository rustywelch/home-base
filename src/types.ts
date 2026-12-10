/**
 * Core data model for home-base.
 *
 * Everything is plain, JSON-serializable data so the store can persist it as-is
 * and so a future UI can consume it without a translation layer. Dates are ISO
 * strings (YYYY-MM-DD) at rest; money is stored in integer cents to avoid float
 * drift.
 */

/** Broad buckets for what an asset is. Keep the list small and stable. */
export const ASSET_CATEGORIES = [
  "appliance",
  "electronics",
  "tool",
  "vehicle",
  "furniture",
  "outdoor",
  "structure",
  "safety",
  "other",
] as const;

export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

/** How a maintenance task recurs. */
export type Recurrence =
  | { kind: "interval"; days: number }
  | { kind: "monthly"; months: number }
  | { kind: "yearly"; months: number }
  | { kind: "once" };

export interface Asset {
  id: string;
  name: string;
  category: AssetCategory;
  /** Where it lives, e.g. "garage", "master bath", "truck". */
  location?: string;
  /** ISO date the item was purchased or put into service. */
  purchasedOn?: string;
  /** Purchase price in integer cents. */
  priceCents?: number;
  retailer?: string;
  model?: string;
  serialNumber?: string;
  /** Length of the manufacturer warranty, in months. */
  warrantyMonths?: number;
  warrantyNotes?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceTask {
  id: string;
  name: string;
  /** Optional link to the asset this task belongs to. */
  assetId?: string;
  /** How often the task recurs. */
  recurrence: Recurrence;
  /** ISO date the task was last completed. */
  lastDoneOn?: string;
  /**
   * Explicit next-due date. When present it wins over the computed date, so a
   * one-off task or a manually rescheduled task is honored.
   */
  nextDueOn?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceEvent {
  id: string;
  assetId: string;
  /** ISO date the service happened. */
  on: string;
  description: string;
  costCents?: number;
  provider?: string;
  createdAt: string;
}

/** The whole persisted document. */
export interface HomeDocument {
  schemaVersion: 1;
  updatedAt: string;
  assets: Asset[];
  tasks: MaintenanceTask[];
  service: ServiceEvent[];
}

export function emptyDocument(now: string): HomeDocument {
  return {
    schemaVersion: 1,
    updatedAt: now,
    assets: [],
    tasks: [],
    service: [],
  };
}