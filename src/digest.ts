/**
 * The digest: a prioritized "what needs attention" report.
 *
 * This is the heart of home-base. It scans every asset and task and surfaces
 * the things that need action, ordered by urgency, so a quick read tells you
 * what to do before it becomes a problem.
 */

import { maintenanceStatus, type MaintenanceInfo } from "./maintenance";
import { warrantyStatus, type WarrantyInfo } from "./warranty";
import type { Asset, HomeDocument, MaintenanceTask } from "./types";

export interface DigestOptions {
  /** ISO date to evaluate against. */
  today: string;
  /** Days before warranty expiry that count as "expiring soon". */
  warrantySoonDays?: number;
  /** Days before a task due date that count as "due soon". */
  maintenanceSoonDays?: number;
}

export interface WarrantyAttention {
  asset: Asset;
  info: WarrantyInfo;
}

export interface MaintenanceAttention {
  task: MaintenanceTask;
  info: MaintenanceInfo;
  asset?: Asset;
}

export interface Digest {
  today: string;
  /** Warranties that have expired but might still be worth a claim or a note. */
  expiredWarranties: WarrantyAttention[];
  /** Warranties expiring within the soon window. */
  expiringWarranties: WarrantyAttention[];
  /** Maintenance tasks that are overdue. */
  overdueTasks: MaintenanceAttention[];
  /** Maintenance tasks due within the soon window. */
  dueSoonTasks: MaintenanceAttention[];
  /** Assets with no warranty information on file. */
  unknownWarranties: Asset[];
  /** Tasks that have never been scheduled. */
  unscheduledTasks: MaintenanceTask[];
  /** Counts for a quick summary line. */
  counts: {
    assets: number;
    tasks: number;
    needsAttention: number;
  };
}

/**
 * Build the digest for a document as of the given date.
 */
export function buildDigest(doc: HomeDocument, options: DigestOptions): Digest {
  const {
    today,
    warrantySoonDays = 30,
    maintenanceSoonDays = 14,
  } = options;

  const assetById = new Map(doc.assets.map((a) => [a.id, a]));

  const expiredWarranties: WarrantyAttention[] = [];
  const expiringWarranties: WarrantyAttention[] = [];
  const unknownWarranties: Asset[] = [];

  for (const asset of doc.assets) {
    const info = warrantyStatus(asset, today, warrantySoonDays);
    if (info.status === "expired") expiredWarranties.push({ asset, info });
    else if (info.status === "expiring-soon") {
      expiringWarranties.push({ asset, info });
    } else if (info.status === "unknown") unknownWarranties.push(asset);
  }

  const overdueTasks: MaintenanceAttention[] = [];
  const dueSoonTasks: MaintenanceAttention[] = [];
  const unscheduledTasks: MaintenanceTask[] = [];

  for (const task of doc.tasks) {
    const info = maintenanceStatus(task, today, maintenanceSoonDays);
    const asset = task.assetId != null ? assetById.get(task.assetId) : undefined;
    if (info.status === "overdue") overdueTasks.push({ task, info, asset });
    else if (info.status === "due-soon") dueSoonTasks.push({ task, info, asset });
    else if (info.status === "unscheduled") unscheduledTasks.push(task);
  }

  // Most urgent first: overdue, then expiring soon, then due soon.
  const needsAttention =
    overdueTasks.length +
    expiringWarranties.length +
    dueSoonTasks.length;

  return {
    today,
    expiredWarranties,
    expiringWarranties,
    overdueTasks,
    dueSoonTasks,
    unknownWarranties,
    unscheduledTasks,
    counts: {
      assets: doc.assets.length,
      tasks: doc.tasks.length,
      needsAttention,
    },
  };
}