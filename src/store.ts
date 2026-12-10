/**
 * Persistence and identity.
 *
 * The document lives in a single JSON file. We keep the in-memory shape and the
 * on-disk shape identical so there is no serialization drift. IDs are short,
 * collision-resistant-enough-for-a-personal-tool random strings with a type
 * prefix so they are readable in logs ("ast_", "tsk_", "svc_").
 */

import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  ASSET_CATEGORIES,
  emptyDocument,
  type Asset,
  type AssetCategory,
  type HomeDocument,
  type MaintenanceTask,
  type ServiceEvent,
} from "./types";

const ID_PREFIX = { asset: "ast", task: "tsk", service: "svc" } as const;

export function newId(kind: keyof typeof ID_PREFIX): string {
  const bytes = randomBytes(6).toString("base64url");
  return `${ID_PREFIX[kind]}_${bytes}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Narrow an unknown value to a known asset category, or "other". */
export function toCategory(value: unknown): AssetCategory {
  return typeof value === "string" &&
    (ASSET_CATEGORIES as readonly string[]).includes(value)
    ? (value as AssetCategory)
    : "other";
}

/**
 * Load a document from disk. A missing file yields an empty document; a
 * malformed file throws so we never silently discard data.
 */
export function loadDocument(path: string): HomeDocument {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return emptyDocument(nowIso());
    throw err;
  }
  const parsed = JSON.parse(raw) as unknown;
  return validateDocument(parsed);
}

/** Write a document to disk, creating parent directories as needed. */
export function saveDocument(path: string, doc: HomeDocument): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(doc, null, 2) + "\n", "utf8");
}

/**
 * Validate and normalize an untrusted parsed JSON value into a HomeDocument.
 * Throws a descriptive error when the shape is wrong.
 */
export function validateDocument(value: unknown): HomeDocument {
  if (typeof value !== "object" || value === null) {
    throw new Error("Document must be an object.");
  }
  const doc = value as Partial<HomeDocument>;
  if (doc.schemaVersion !== 1) {
    throw new Error(`Unsupported schemaVersion: ${String(doc.schemaVersion)}`);
  }
  if (!Array.isArray(doc.assets) || !Array.isArray(doc.tasks) || !Array.isArray(doc.service)) {
    throw new Error("Document must have assets, tasks, and service arrays.");
  }
  for (const asset of doc.assets) assertAsset(asset);
  for (const task of doc.tasks) assertTask(task);
  for (const event of doc.service) assertServiceEvent(event);
  return {
    schemaVersion: 1,
    updatedAt: typeof doc.updatedAt === "string" ? doc.updatedAt : nowIso(),
    assets: doc.assets,
    tasks: doc.tasks,
    service: doc.service,
  };
}

function assertAsset(value: unknown): asserts value is Asset {
  const a = value as Partial<Asset>;
  if (typeof a !== "object" || a === null) throw new Error("Asset must be an object.");
  if (typeof a.id !== "string" || typeof a.name !== "string") {
    throw new Error("Asset needs id and name.");
  }
  a.category = toCategory(a.category);
}

function assertTask(value: unknown): asserts value is MaintenanceTask {
  const t = value as Partial<MaintenanceTask>;
  if (typeof t !== "object" || t === null) throw new Error("Task must be an object.");
  if (typeof t.id !== "string" || typeof t.name !== "string") {
    throw new Error("Task needs id and name.");
  }
  if (typeof t.recurrence !== "object" || t.recurrence === null || typeof t.recurrence.kind !== "string") {
    throw new Error("Task needs a recurrence with a kind.");
  }
}

function assertServiceEvent(value: unknown): asserts value is ServiceEvent {
  const e = value as Partial<ServiceEvent>;
  if (typeof e !== "object" || e === null) throw new Error("Service event must be an object.");
  if (typeof e.id !== "string" || typeof e.assetId !== "string" || typeof e.on !== "string") {
    throw new Error("Service event needs id, assetId, and on.");
  }
}