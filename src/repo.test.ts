import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  addAsset,
  addTask,
  emptyDocument,
  findAsset,
  findTask,
  logService,
  markTaskDone,
  NotFoundError,
  removeAsset,
  removeTask,
} from "./repo";
import { loadDocument, saveDocument } from "./store";
import type { HomeDocument } from "./types";

let tempDirs: string[] = [];

function tempDoc(): HomeDocument {
  const dir = mkdtempSync(join(tmpdir(), "home-base-"));
  tempDirs.push(dir);
  return emptyDocument("2026-01-01T00:00:00Z");
}

afterEach(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
  tempDirs = [];
});

describe("addAsset", () => {
  it("appends an asset with an id and defaults", () => {
    const doc = addAsset(tempDoc(), { name: "Furnace", category: "appliance" });
    expect(doc.assets).toHaveLength(1);
    const a = doc.assets[0]!;
    expect(a.id).toMatch(/^ast_/);
    expect(a.name).toBe("Furnace");
    expect(a.category).toBe("appliance");
    expect(a.createdAt).toBeTruthy();
  });

  it("defaults the category to other", () => {
    const doc = addAsset(tempDoc(), { name: "Thing" });
    expect(doc.assets[0]!.category).toBe("other");
  });

  it("does not mutate the input document", () => {
    const base = tempDoc();
    addAsset(base, { name: "Furnace" });
    expect(base.assets).toHaveLength(0);
  });
});

describe("addTask", () => {
  it("appends a task", () => {
    const doc = addTask(tempDoc(), { name: "Filter", recurrence: { kind: "interval", days: 90 } });
    expect(doc.tasks).toHaveLength(1);
    expect(doc.tasks[0]!.id).toMatch(/^tsk_/);
  });

  it("rejects a task pointing at a missing asset", () => {
    expect(() =>
      addTask(tempDoc(), { name: "Filter", assetId: "ast_nope", recurrence: { kind: "once" } }),
    ).toThrow(NotFoundError);
  });

  it("accepts a task pointing at a real asset", () => {
    let doc = addAsset(tempDoc(), { name: "Furnace" });
    doc = addTask(doc, { name: "Filter", assetId: doc.assets[0]!.id, recurrence: { kind: "once" } });
    expect(doc.tasks[0]!.assetId).toBe(doc.assets[0]!.id);
  });
});

describe("logService", () => {
  it("records service against an asset", () => {
    let doc = addAsset(tempDoc(), { name: "Furnace" });
    const id = doc.assets[0]!.id;
    doc = logService(doc, { assetId: id, on: "2026-05-01", description: "Tune-up", costCents: 12000 });
    expect(doc.service).toHaveLength(1);
    expect(doc.service[0]!.description).toBe("Tune-up");
  });

  it("rejects service for a missing asset", () => {
    expect(() =>
      logService(tempDoc(), { assetId: "ast_nope", on: "2026-05-01", description: "x" }),
    ).toThrow(NotFoundError);
  });
});

describe("markTaskDone", () => {
  it("sets lastDoneOn and clears the explicit due date", () => {
    let doc = addTask(tempDoc(), {
      name: "Filter",
      recurrence: { kind: "interval", days: 90 },
      lastDoneOn: "2026-01-01",
      nextDueOn: "2026-04-01",
    });
    const id = doc.tasks[0]!.id;
    doc = markTaskDone(doc, id, "2026-06-01");
    const t = doc.tasks[0]!;
    expect(t.lastDoneOn).toBe("2026-06-01");
    expect(t.nextDueOn).toBeUndefined();
  });

  it("throws for a missing task", () => {
    expect(() => markTaskDone(tempDoc(), "tsk_nope", "2026-06-01")).toThrow(NotFoundError);
  });
});

describe("remove", () => {
  it("removes an asset and detaches its tasks and service", () => {
    let doc = addAsset(tempDoc(), { name: "Furnace" });
    const id = doc.assets[0]!.id;
    doc = addTask(doc, { name: "Filter", assetId: id, recurrence: { kind: "once" } });
    doc = logService(doc, { assetId: id, on: "2026-05-01", description: "x" });
    doc = removeAsset(doc, id);
    expect(doc.assets).toHaveLength(0);
    expect(doc.tasks[0]!.assetId).toBeUndefined();
    expect(doc.service).toHaveLength(0);
  });

  it("removes a task", () => {
    let doc = addTask(tempDoc(), { name: "Filter", recurrence: { kind: "once" } });
    doc = removeTask(doc, doc.tasks[0]!.id);
    expect(doc.tasks).toHaveLength(0);
  });

  it("throws when removing something missing", () => {
    expect(() => removeAsset(tempDoc(), "ast_nope")).toThrow(NotFoundError);
    expect(() => removeTask(tempDoc(), "tsk_nope")).toThrow(NotFoundError);
  });
});

describe("find helpers", () => {
  it("finds by id or name", () => {
    const doc = addAsset(tempDoc(), { name: "Furnace" });
    const a = doc.assets[0]!;
    expect(findAsset(doc, a.id)?.name).toBe("Furnace");
    expect(findAsset(doc, "Furnace")?.id).toBe(a.id);
    expect(findAsset(doc, "nope")).toBeUndefined();
  });

  it("finds a task by id or name", () => {
    const doc = addTask(tempDoc(), { name: "Filter", recurrence: { kind: "once" } });
    const t = doc.tasks[0]!;
    expect(findTask(doc, t.id)?.name).toBe("Filter");
    expect(findTask(doc, "Filter")?.id).toBe(t.id);
  });
});

describe("store round-trip", () => {
  it("saves and loads a document", () => {
    const dir = mkdtempSync(join(tmpdir(), "home-base-"));
    tempDirs.push(dir);
    const path = join(dir, "data.json");
    let doc = addAsset(emptyDocument("2026-01-01T00:00:00Z"), { name: "Furnace", category: "appliance" });
    doc = addTask(doc, { name: "Filter", recurrence: { kind: "interval", days: 90 } });
    saveDocument(path, doc);
    const loaded = loadDocument(path);
    expect(loaded.assets).toHaveLength(1);
    expect(loaded.tasks).toHaveLength(1);
    expect(loaded.assets[0]!.name).toBe("Furnace");
  });

  it("returns an empty document for a missing file", () => {
    const dir = mkdtempSync(join(tmpdir(), "home-base-"));
    tempDirs.push(dir);
    const doc = loadDocument(join(dir, "missing.json"));
    expect(doc.assets).toHaveLength(0);
    expect(doc.schemaVersion).toBe(1);
  });

  it("throws on a malformed document", () => {
    const dir = mkdtempSync(join(tmpdir(), "home-base-"));
    tempDirs.push(dir);
    const path = join(dir, "bad.json");
    saveDocument(path, { schemaVersion: 99 } as unknown as HomeDocument);
    expect(() => loadDocument(path)).toThrow();
  });
});