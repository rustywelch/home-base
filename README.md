# home-base

A personal foreman for your home. It keeps track of the things you own, the
warranties on them, and the maintenance they need, then tells you what needs
attention before it becomes a problem.

Think of it as the job-site foreman for your house: it knows every asset, when
each warranty runs out, and when the filter, the water heater, and the smoke
detectors are due — and it hands you a short punch list instead of making you
remember any of it.

## What it does

- **Asset registry** — appliances, tools, vehicles, electronics, and more, with
  purchase date, price, retailer, model, serial number, and location.
- **Warranty tracking** — computes each warranty's end date from the purchase
  date and length, and flags the ones expiring soon or already expired.
- **Maintenance schedules** — recurring tasks on day, month, or year intervals
  (or one-offs), with last-completed and next-due dates.
- **Service history** — log repairs and tune-ups against an asset, with cost and
  provider.
- **The digest** — `home-base due` prints a prioritized punch list: overdue
  maintenance first, then warranties expiring soon, then tasks due soon.
- **Markdown report** — `home-base report` renders the same digest as Markdown,
  ready to drop into a note, a brain, or an email.

Everything is stored in a single JSON file (`home-base.json` by default), so it
is easy to back up, version, or sync.

## Install

```sh
npm install
npm run build
npm link        # puts `home-base` on your PATH
```

Or run it straight from the build without linking:

```sh
node dist/cli.js --help
```

## Use it

```sh
# Start from a small realistic set so the tool is useful immediately.
home-base seed

# Track something you own.
home-base add asset "Furnace" --category appliance --location garage \
  --purchased 2025-10-15 --price 4200 --warranty 120

# Schedule its maintenance.
home-base add task "Replace HVAC filter" --asset Furnace --every-days 90 \
  --last-done 2026-07-01

# Record a repair.
home-base log service Furnace --on 2026-11-15 --desc "Annual tune-up" \
  --cost 180 --provider "Cool Air Co"

# Mark a task done; the next due date recomputes automatically.
home-base done "Replace HVAC filter"

# See what needs attention.
home-base due

# Or get a Markdown report.
home-base report
```

## Commands

| Command | What it does |
|---|---|
| `add asset <name>` | Add an asset. `--category --location --purchased --price --retailer --model --serial --warranty --warranty-notes --notes` |
| `add task <name>` | Add a maintenance task. `--asset --every-days N \| --every-months N \| --every-yearly \| --once --last-done --due --notes` |
| `log service <asset>` | Record service. `--on --desc --cost --provider` |
| `done <task>` | Mark a task completed today, or `--on <date>`. |
| `list assets\|tasks` | List everything. |
| `show <id-or-name>` | Show one asset (with history and tasks) or task. |
| `due` | The prioritized punch list. |
| `report` | Render the digest as Markdown. |
| `remove asset\|task <id-or-name>` | Delete an asset or task. |
| `seed` | Add a small realistic starter set. |

Global options: `--file <path>` (data file, default `./home-base.json`),
`--warranty-soon <days>` (default 30), `--maintenance-soon <days>` (default 14).

## Design notes

- **Pure logic, thin shell.** The date math, warranty status, maintenance
  scheduling, digest, and report are pure functions in their own modules. The
  CLI only parses arguments, calls them, and prints. That keeps the behavior
  easy to test and leaves the door open for a UI later.
- **Honest about what it does not know.** A warranty is only "active" or
  "expired" when there is a purchase date and a length. Otherwise it is
  `unknown`, because a wrong "expired" is worse than an honest "we don't know."
- **Dates are calendar days, not instants.** All date math is done in UTC on
  plain `YYYY-MM-DD` strings, so a due date means the same thing on every
  machine regardless of timezone. Month arithmetic clamps to the end of the
  target month (Jan 31 + 1 month is Feb 28, not Mar 3).
- **Money is integer cents.** No floating-point drift in prices or costs.
- **Mutations return new documents.** The repository never mutates its input,
  which keeps the tests pure and the behavior predictable.

## Development

```sh
npm run typecheck   # tsc --noEmit
npm run test        # vitest run
npm run build       # emit dist/
npm run check       # all of the above
```

## Scope

This is a personal tool. It is deliberately independent of any company system
and stores everything locally in one JSON file. It does not sync, does not
connect to a cloud, and does not phone home.