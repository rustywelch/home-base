/**
 * Maintenance scheduling.
 *
 * A task is due when its next-due date arrives. The next-due date is either
 * explicit (a one-off task or a manual reschedule) or computed from the last
 * completion plus the recurrence interval. When a task has never been done and
 * has no explicit date, we treat it as due now so it surfaces instead of being
 * silently ignored.
 */

import { addDays, addMonths, daysBetween, isBefore } from "./dates";
import type { MaintenanceTask, Recurrence } from "./types";

export type MaintenanceStatus =
  | "overdue"
  | "due-soon"
  | "upcoming"
  | "unscheduled";

export interface MaintenanceInfo {
  status: MaintenanceStatus;
  /** ISO date the task is next due, when computable. */
  dueOn?: string;
  /** Days from today until due. Negative when overdue. */
  daysUntilDue?: number;
  reason: string;
}

/** Compute the next due date from a recurrence and a last-completion date. */
export function computeNextDue(
  recurrence: Recurrence,
  lastDoneOn: string,
): string | undefined {
  switch (recurrence.kind) {
    case "interval":
      return addDays(lastDoneOn, recurrence.days);
    case "monthly":
      return addMonths(lastDoneOn, recurrence.months);
    case "yearly":
      // `months` already expresses the full interval (12 for a year), so add
      // it directly rather than multiplying again.
      return addMonths(lastDoneOn, recurrence.months);
    case "once":
      return undefined;
  }
}

/**
 * Resolve the effective next-due date for a task.
 *
 * Precedence: explicit nextDueOn, then lastDoneOn + recurrence, then undefined
 * (never scheduled).
 */
export function effectiveDueDate(task: MaintenanceTask): string | undefined {
  if (task.nextDueOn != null) return task.nextDueOn;
  if (task.lastDoneOn != null) {
    return computeNextDue(task.recurrence, task.lastDoneOn);
  }
  return undefined;
}

/**
 * Compute the maintenance status for a task as of `todayIso`.
 *
 * @param task     the task to evaluate
 * @param today    ISO date to evaluate against
 * @param soonDays how many days before the due date counts as "due soon"
 */
export function maintenanceStatus(
  task: MaintenanceTask,
  today: string,
  soonDays = 14,
): MaintenanceInfo {
  const dueOn = effectiveDueDate(task);

  if (dueOn == null) {
    // Never done and no explicit date: surface it so it is not forgotten.
    if (task.recurrence.kind === "once") {
      return {
        status: "unscheduled",
        reason: "One-off task with no date set.",
      };
    }
    return {
      status: "due-soon",
      daysUntilDue: 0,
      reason: "Never completed and no date set; treat as due now.",
    };
  }

  const daysUntilDue = daysBetween(today, dueOn);

  if (isBefore(dueOn, today)) {
    return {
      status: "overdue",
      dueOn,
      daysUntilDue,
      reason: `Overdue since ${dueOn} (${Math.abs(daysUntilDue)} days ago).`,
    };
  }

  if (daysUntilDue <= soonDays) {
    return {
      status: "due-soon",
      dueOn,
      daysUntilDue,
      reason:
        daysUntilDue === 0
          ? `Due today (${dueOn}).`
          : `Due ${dueOn}, in ${daysUntilDue} days.`,
    };
  }

  return {
    status: "upcoming",
    dueOn,
    daysUntilDue,
    reason: `Next due ${dueOn} (${daysUntilDue} days away).`,
  };
}

/**
 * Advance a recurring task after it was completed on `doneOn`, returning the
 * fields to persist. The explicit nextDueOn is cleared so the next date is
 * recomputed from the new completion.
 */
export function completeTask(
  task: MaintenanceTask,
  doneOn: string,
): { lastDoneOn: string; nextDueOn?: undefined } {
  return { lastDoneOn: doneOn, nextDueOn: undefined };
}