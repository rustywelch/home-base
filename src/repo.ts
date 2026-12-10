/**
 * Repository: the operations that read and mutate the document.
 *
 * Every mutation returns a new document (the input is not mutated) so callers
 * can reason about changes and tests stay pure. The CLI is a thin shell over
 * these functions.
 */

import { nowIso, newId } from "./store";
import { completeTask } from "./maintenance";
import {
  emptyDocument,
  type Asset,
  type AssetCategory,
  type HomeDocument,
  type MaintenanceTask,
  type Recurrence,
  type ServiceEvent,
} from "./types";

export class NotFoundError extends Error {
  constructor(kind: string, id: string) {
    super(`No ${kind} with id "${id}".`);
    this.name = "NotFoundError";
  }
}

export interface AddAssetInput {
  name: string;
  category?: AssetCategory;
  location?: string;
  purchasedOn?: string;
  priceCents?: number;
  retailer?: string;
  model?: string;
  serialNumber?: string;
  warrantyMonths?: number;
  warrantyNotes?: string;
  notes?: string;
}

export interface AddTaskInput {
  name: string;
  assetId?: string;
  recurrence: Recurrence;
  lastDoneOn?: string;
  nextDueOn?: string;
  notes?: string;
}

export interface LogServiceInput {
  assetId: string;
  on: string;
  description: string;
  costCents?: number;
  provider?: string;
}

function touch(doc: HomeDocument): HomeDocument {
  return { ...doc, updatedAt: nowIso() };
}

export function addAsset(doc: HomeDocument, input: AddAssetInput): HomeDocument {
  const now = nowIso();
  const asset: Asset = {
    id: newId("asset"),
    name: input.name,
    category: input.category ?? "other",
    createdAt: now,
    updatedAt: now,
    ...omitUndefined(input),
  };
  return touch({ ...doc, assets: [...doc.assets, asset] });
}

export function addTask(doc: HomeDocument, input: AddTaskInput): HomeDocument {
  if (input.assetId != null && !doc.assets.some((a) => a.id === input.assetId)) {
    throw new NotFoundError("asset", input.assetId);
  }
  const now = nowIso();
  const task: MaintenanceTask = {
    id: newId("task"),
    name: input.name,
    recurrence: input.recurrence,
    createdAt: now,
    updatedAt: now,
    ...omitUndefined(input),
  };
  return touch({ ...doc, tasks: [...doc.tasks, task] });
}

export function logService(doc: HomeDocument, input: LogServiceInput): HomeDocument {
  if (!doc.assets.some((a) => a.id === input.assetId)) {
    throw new NotFoundError("asset", input.assetId);
  }
  const now = nowIso();
  const event: ServiceEvent = {
    id: newId("service"),
    createdAt: now,
    ...input,
  };
  return touch({ ...doc, service: [...doc.service, event] });
}

/**
 * Mark a recurring task as completed on `doneOn`. Clears any explicit next-due
 * date so the next date is recomputed from the new completion.
 */
export function markTaskDone(
  doc: HomeDocument,
  taskId: string,
  doneOn: string,
): HomeDocument {
  const index = doc.tasks.findIndex((t) => t.id === taskId);
  if (index === -1) throw new NotFoundError("task", taskId);
  const existing = doc.tasks[index]!;
  const updates = completeTask(existing, doneOn);
  const tasks = [...doc.tasks];
  tasks[index] = {
    ...existing,
    ...updates,
    updatedAt: nowIso(),
  };
  return touch({ ...doc, tasks });
}

export function removeAsset(doc: HomeDocument, assetId: string): HomeDocument {
  if (!doc.assets.some((a) => a.id === assetId)) {
    throw new NotFoundError("asset", assetId);
  }
  // Detach tasks and service history that pointed at this asset rather than
  // leaving dangling references.
  return touch({
    ...doc,
    assets: doc.assets.filter((a) => a.id !== assetId),
    tasks: doc.tasks.map((t) =>
      t.assetId === assetId ? { ...t, assetId: undefined } : t,
    ),
    service: doc.service.filter((e) => e.assetId !== assetId),
  });
}

export function removeTask(doc: HomeDocument, taskId: string): HomeDocument {
  if (!doc.tasks.some((t) => t.id === taskId)) {
    throw new NotFoundError("task", taskId);
  }
  return touch({ ...doc, tasks: doc.tasks.filter((t) => t.id !== taskId) });
}

export function findAsset(doc: HomeDocument, idOrName: string): Asset | undefined {
  return doc.assets.find((a) => a.id === idOrName || a.name === idOrName);
}

export function findTask(doc: HomeDocument, idOrName: string): MaintenanceTask | undefined {
  return doc.tasks.find((t) => t.id === idOrName || t.name === idOrName);
}

export { emptyDocument };

function omitUndefined<T extends object>(input: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      out[key as keyof T] = value as T[keyof T];
    }
  }
  return out;
}