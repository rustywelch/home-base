#!/usr/bin/env node
/**
 * home-base CLI.
 *
 * A thin, friendly shell over the repository and digest logic. All the real
 * work lives in the pure modules; this file parses arguments, calls them, and
 * prints results.
 */

import { resolve } from "node:path";
import { buildDigest } from "./digest";
import { renderMarkdownReport } from "./report";
import {
  addAsset,
  addTask,
  findAsset,
  findTask,
  logService,
  markTaskDone,
  NotFoundError,
  removeAsset,
  removeTask,
} from "./repo";
import { loadDocument, saveDocument, toCategory } from "./store";
import { todayIso } from "./dates";
import type { Asset, HomeDocument, MaintenanceTask, Recurrence } from "./types";

const DEFAULT_FILE = "home-base.json";

// ---------------------------------------------------------------------------
// Argument parsing
// ---------------------------------------------------------------------------

interface ParsedArgs {
  positional: string[];
  options: Map<string, string>;
  flags: Set<string>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = [];
  const options = new Map<string, string>();
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg.startsWith("--")) {
      const body = arg.slice(2);
      const eq = body.indexOf("=");
      if (eq !== -1) {
        options.set(body.slice(0, eq), body.slice(eq + 1));
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          options.set(body, next);
          i++;
        } else {
          flags.add(body);
        }
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, options, flags };
}

function opt(args: ParsedArgs, name: string): string | undefined {
  return args.options.get(name);
}

function requireOpt(args: ParsedArgs, name: string): string {
  const value = args.options.get(name);
  if (value === undefined) {
    throw new UserError(`Missing required --${name}.`);
  }
  return value;
}

function intOpt(args: ParsedArgs, name: string): number | undefined {
  const raw = args.options.get(name);
  if (raw === undefined) return undefined;
  const n = Number(raw);
  if (!Number.isInteger(n)) throw new UserError(`--${name} must be a whole number.`);
  return n;
}

function dollarsToCents(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new UserError(`--price must be a positive number.`);
  return Math.round(n * 100);
}

class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

// ---------------------------------------------------------------------------
// Recurrence parsing
// ---------------------------------------------------------------------------

function parseRecurrence(args: ParsedArgs): Recurrence {
  const days = intOpt(args, "every-days");
  const months = intOpt(args, "every-months");
  const yearly = args.flags.has("every-yearly");
  const once = args.flags.has("once");
  const given = [days, months, yearly, once].filter((v) => v !== undefined && v !== false);
  if (given.length === 0) {
    throw new UserError(
      "A task needs a schedule: --every-days N, --every-months N, --every-yearly, or --once.",
    );
  }
  if (given.length > 1) {
    throw new UserError("Give only one schedule flag.");
  }
  if (days !== undefined) return { kind: "interval", days };
  if (months !== undefined) return { kind: "monthly", months };
  if (yearly) return { kind: "yearly", months: 12 };
  return { kind: "once" };
}

// ---------------------------------------------------------------------------
// Output helpers
// ---------------------------------------------------------------------------

function money(cents: number | undefined): string {
  if (cents == null) return "";
  return `$${(cents / 100).toFixed(2)}`;
}

function printAsset(asset: Asset): void {
  const bits = [`${asset.name} [${asset.category}]`];
  if (asset.location) bits.push(`@ ${asset.location}`);
  if (asset.purchasedOn) bits.push(`bought ${asset.purchasedOn}`);
  const price = money(asset.priceCents);
  if (price) bits.push(price);
  if (asset.warrantyMonths != null) bits.push(`warranty ${asset.warrantyMonths}mo`);
  console.log(`  ${asset.id}  ${bits.join(" · ")}`);
}

function printTask(task: MaintenanceTask): void {
  const sched = describeRecurrence(task.recurrence);
  const bits = [`${task.name} (${sched})`];
  if (task.lastDoneOn) bits.push(`last ${task.lastDoneOn}`);
  if (task.nextDueOn) bits.push(`due ${task.nextDueOn}`);
  console.log(`  ${task.id}  ${bits.join(" · ")}`);
}

function describeRecurrence(r: Recurrence): string {
  switch (r.kind) {
    case "interval":
      return `every ${r.days}d`;
    case "monthly":
      return `every ${r.months}mo`;
    case "yearly":
      return `every ${r.months}mo`;
    case "once":
      return "once";
  }
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

function cmdAddAsset(doc: HomeDocument, args: ParsedArgs): HomeDocument {
  // positional is ["add", "asset", <name>, ...]
  const name = args.positional[2];
  if (!name) throw new UserError("Usage: home-base add asset <name> [options]");
  return addAsset(doc, {
    name,
    category: toCategory(opt(args, "category")),
    location: opt(args, "location"),
    purchasedOn: opt(args, "purchased"),
    priceCents: dollarsToCents(opt(args, "price")),
    retailer: opt(args, "retailer"),
    model: opt(args, "model"),
    serialNumber: opt(args, "serial"),
    warrantyMonths: intOpt(args, "warranty"),
    warrantyNotes: opt(args, "warranty-notes"),
    notes: opt(args, "notes"),
  });
}

function cmdAddTask(doc: HomeDocument, args: ParsedArgs): HomeDocument {
  // positional is ["add", "task", <name>, ...]
  const name = args.positional[2];
  if (!name) throw new UserError("Usage: home-base add task <name> [options]");
  const assetRef = opt(args, "asset");
  let assetId: string | undefined;
  if (assetRef !== undefined) {
    const asset = findAsset(doc, assetRef);
    if (!asset) throw new NotFoundError("asset", assetRef);
    assetId = asset.id;
  }
  return addTask(doc, {
    name,
    assetId,
    recurrence: parseRecurrence(args),
    lastDoneOn: opt(args, "last-done"),
    nextDueOn: opt(args, "due"),
    notes: opt(args, "notes"),
  });
}

function cmdLogService(doc: HomeDocument, args: ParsedArgs): HomeDocument {
  // positional is ["log", "service", <asset>, ...]
  const assetRef = args.positional[2];
  if (!assetRef) throw new UserError("Usage: home-base log service <asset> --on <date> --desc <text>");
  const asset = findAsset(doc, assetRef);
  if (!asset) throw new NotFoundError("asset", assetRef);
  return logService(doc, {
    assetId: asset.id,
    on: requireOpt(args, "on"),
    description: requireOpt(args, "desc"),
    costCents: dollarsToCents(opt(args, "cost")),
    provider: opt(args, "provider"),
  });
}

function cmdDone(doc: HomeDocument, args: ParsedArgs): HomeDocument {
  const taskRef = args.positional[1];
  if (!taskRef) throw new UserError("Usage: home-base done <task> [--on <date>]");
  const task = findTask(doc, taskRef);
  if (!task) throw new NotFoundError("task", taskRef);
  const on = opt(args, "on") ?? todayIso();
  return markTaskDone(doc, task.id, on);
}

function cmdRemove(doc: HomeDocument, args: ParsedArgs): HomeDocument {
  const kind = args.positional[1];
  const ref = args.positional[2];
  if (!ref) throw new UserError("Usage: home-base remove asset|task <id-or-name>");
  if (kind === "asset") {
    const asset = findAsset(doc, ref);
    if (!asset) throw new NotFoundError("asset", ref);
    return removeAsset(doc, asset.id);
  }
  if (kind === "task") {
    const task = findTask(doc, ref);
    if (!task) throw new NotFoundError("task", ref);
    return removeTask(doc, task.id);
  }
  throw new UserError(`Unknown remove kind "${kind}". Use asset or task.`);
}

function cmdList(doc: HomeDocument, args: ParsedArgs): void {
  const kind = args.positional[1] ?? "assets";
  if (kind === "assets") {
    if (doc.assets.length === 0) {
      console.log("No assets yet. Add one: home-base add asset \"Furnace\" --category appliance");
      return;
    }
    console.log(`Assets (${doc.assets.length}):`);
    for (const asset of doc.assets) printAsset(asset);
  } else if (kind === "tasks") {
    if (doc.tasks.length === 0) {
      console.log("No maintenance tasks yet. Add one: home-base add task \"Replace HVAC filter\" --every-days 90");
      return;
    }
    console.log(`Maintenance tasks (${doc.tasks.length}):`);
    for (const task of doc.tasks) printTask(task);
  } else {
    throw new UserError(`Unknown list kind "${kind}". Use assets or tasks.`);
  }
}

function cmdShow(doc: HomeDocument, args: ParsedArgs): void {
  const ref = args.positional[1];
  if (!ref) throw new UserError("Usage: home-base show <id-or-name>");
  const asset = findAsset(doc, ref);
  if (asset) {
    printAsset(asset);
    const events = doc.service.filter((e) => e.assetId === asset.id);
    if (events.length > 0) {
      console.log(`  Service history (${events.length}):`);
      for (const e of events) {
        const cost = money(e.costCents);
        console.log(`    ${e.on}  ${e.description}${cost ? ` (${cost})` : ""}${e.provider ? ` — ${e.provider}` : ""}`);
      }
    }
    const tasks = doc.tasks.filter((t) => t.assetId === asset.id);
    if (tasks.length > 0) {
      console.log(`  Maintenance (${tasks.length}):`);
      for (const t of tasks) printTask(t);
    }
    return;
  }
  const task = findTask(doc, ref);
  if (task) {
    printTask(task);
    return;
  }
  throw new NotFoundError("asset or task", ref);
}

function cmdDue(doc: HomeDocument, args: ParsedArgs): void {
  const digest = buildDigest(doc, {
    today: todayIso(),
    warrantySoonDays: intOpt(args, "warranty-soon") ?? 30,
    maintenanceSoonDays: intOpt(args, "maintenance-soon") ?? 14,
  });
  const { counts } = digest;
  console.log(`Home base — ${digest.today}`);
  console.log(`${counts.assets} assets · ${counts.tasks} tasks · ${counts.needsAttention} need attention`);
  console.log("");

  if (digest.overdueTasks.length > 0) {
    console.log("OVERDUE");
    for (const { task, info, asset } of digest.overdueTasks) {
      console.log(`  ! ${task.name}${asset ? ` (${asset.name})` : ""}: ${info.reason}`);
    }
    console.log("");
  }
  if (digest.expiringWarranties.length > 0) {
    console.log("WARRANTIES EXPIRING SOON");
    for (const { asset, info } of digest.expiringWarranties) {
      console.log(`  ~ ${asset.name}: ${info.reason}`);
    }
    console.log("");
  }
  if (digest.dueSoonTasks.length > 0) {
    console.log("DUE SOON");
    for (const { task, info, asset } of digest.dueSoonTasks) {
      console.log(`  · ${task.name}${asset ? ` (${asset.name})` : ""}: ${info.reason}`);
    }
    console.log("");
  }
  if (digest.expiredWarranties.length > 0) {
    console.log("RECENTLY EXPIRED WARRANTIES");
    for (const { asset, info } of digest.expiredWarranties) {
      console.log(`  - ${asset.name}: ${info.reason}`);
    }
    console.log("");
  }
  if (digest.unknownWarranties.length > 0) {
    console.log("MISSING WARRANTY INFO");
    for (const asset of digest.unknownWarranties) {
      console.log(`  ? ${asset.name}: add --purchased and --warranty`);
    }
    console.log("");
  }
  if (counts.needsAttention === 0) {
    console.log("Nothing needs attention. The house is happy.");
  }
}

function cmdReport(doc: HomeDocument, args: ParsedArgs): void {
  const digest = buildDigest(doc, {
    today: todayIso(),
    warrantySoonDays: intOpt(args, "warranty-soon") ?? 30,
    maintenanceSoonDays: intOpt(args, "maintenance-soon") ?? 14,
  });
  process.stdout.write(renderMarkdownReport(digest));
}

function cmdSeed(doc: HomeDocument): HomeDocument {
  // A small, realistic starter set so the tool is useful immediately.
  let next = doc;
  const today = todayIso();
  const lastYear = String(Number(today.slice(0, 4)) - 1);

  next = addAsset(next, {
    name: "Furnace",
    category: "appliance",
    location: "garage",
    purchasedOn: `${lastYear}-10-15`,
    priceCents: 420000,
    retailer: "Supply House",
    model: "HeatCore 90",
    warrantyMonths: 10 * 12,
  });
  next = addAsset(next, {
    name: "Water heater",
    category: "appliance",
    location: "garage",
    purchasedOn: `${lastYear}-03-02`,
    priceCents: 95000,
    warrantyMonths: 6 * 12,
  });
  next = addAsset(next, {
    name: "Shop vac",
    category: "tool",
    location: "shed",
    purchasedOn: today,
    priceCents: 7900,
    warrantyMonths: 5 * 12,
  });

  const furnace = findAsset(next, "Furnace")!;
  const heater = findAsset(next, "Water heater")!;

  next = addTask(next, {
    name: "Replace HVAC filter",
    assetId: furnace.id,
    recurrence: { kind: "interval", days: 90 },
    lastDoneOn: `${today.slice(0, 4)}-07-01`,
  });
  next = addTask(next, {
    name: "Flush water heater",
    assetId: heater.id,
    recurrence: { kind: "yearly", months: 12 },
    lastDoneOn: `${lastYear}-03-15`,
  });
  next = addTask(next, {
    name: "Test smoke detector batteries",
    recurrence: { kind: "yearly", months: 12 },
  });
  return next;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const USAGE = `home-base — a personal foreman for your home

Usage: home-base [--file <path>] <command> [args] [options]

Commands:
  add asset <name>     Add an asset.
                       --category --location --purchased <date> --price <dollars>
                       --retailer --model --serial --warranty <months>
                       --warranty-notes --notes
  add task <name>      Add a maintenance task.
                       --asset <id-or-name> --every-days N | --every-months N
                       | --every-yearly | --once  --last-done <date> --due <date>
  log service <asset>  Record service. --on <date> --desc <text> [--cost <dollars>] [--provider]
  done <task>          Mark a task completed today (or --on <date>).
  list assets|tasks    List everything.
  show <id-or-name>    Show one asset (with history) or task.
  due                  What needs attention, most urgent first.
  report               Render the digest as Markdown.
  remove asset|task <id-or-name>
                       Delete an asset or task.
  seed                 Add a small realistic starter set.

Options:
  --file <path>        Data file (default ./home-base.json).
  --warranty-soon <days>      Window for "expiring soon" (default 30).
  --maintenance-soon <days>   Window for "due soon" (default 14).
`;

function main(argv: string[]): number {
  const args = parseArgs(argv);
  const file = resolve(opt(args, "file") ?? DEFAULT_FILE);

  if (args.flags.has("help") || args.positional.length === 0) {
    process.stdout.write(USAGE);
    return 0;
  }

  let doc = loadDocument(file);
  const command = args.positional[0];

  switch (command) {
    case "add": {
      const kind = args.positional[1];
      if (kind === "asset") doc = cmdAddAsset(doc, args);
      else if (kind === "task") doc = cmdAddTask(doc, args);
      else throw new UserError("Usage: home-base add asset|task <name>");
      saveDocument(file, doc);
      console.log("Saved.");
      break;
    }
    case "log": {
      if (args.positional[1] !== "service") throw new UserError("Usage: home-base log service <asset>");
      doc = cmdLogService(doc, args);
      saveDocument(file, doc);
      console.log("Saved.");
      break;
    }
    case "done":
      doc = cmdDone(doc, args);
      saveDocument(file, doc);
      console.log("Marked done.");
      break;
    case "remove":
      doc = cmdRemove(doc, args);
      saveDocument(file, doc);
      console.log("Removed.");
      break;
    case "seed":
      doc = cmdSeed(doc);
      saveDocument(file, doc);
      console.log("Seeded starter data.");
      break;
    case "list":
      cmdList(doc, args);
      break;
    case "show":
      cmdShow(doc, args);
      break;
    case "due":
      cmdDue(doc, args);
      break;
    case "report":
      cmdReport(doc, args);
      break;
    default:
      throw new UserError(`Unknown command "${command}". Run with --help.`);
  }
  return 0;
}

try {
  process.exit(main(process.argv.slice(2)));
} catch (err) {
  if (err instanceof UserError || err instanceof NotFoundError) {
    console.error(`error: ${err.message}`);
    process.exit(1);
  }
  throw err;
}