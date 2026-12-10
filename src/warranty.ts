/**
 * Warranty status for an asset.
 *
 * A warranty is only knowable when we have both a purchase date and a warranty
 * length. Anything else is "unknown" rather than guessed, because a wrong
 * "expired" is worse than an honest "we don't know".
 */

import { addMonths, daysBetween, isBefore } from "./dates";
import type { Asset } from "./types";

export type WarrantyStatus =
  | "active"
  | "expiring-soon"
  | "expired"
  | "unknown";

export interface WarrantyInfo {
  status: WarrantyStatus;
  /** ISO date the warranty ends, when computable. */
  endsOn?: string;
  /** Days from today until the warranty ends. Negative when already expired. */
  daysRemaining?: number;
  /** Human explanation of why the status is what it is. */
  reason: string;
}

/**
 * Compute the warranty status for an asset as of `todayIso`.
 *
 * @param asset      the asset to evaluate
 * @param today      ISO date to evaluate against (defaults handled by caller)
 * @param soonDays   how many days before expiry counts as "expiring soon"
 */
export function warrantyStatus(
  asset: Asset,
  today: string,
  soonDays = 30,
): WarrantyInfo {
  if (asset.purchasedOn == null || asset.warrantyMonths == null) {
    const missing: string[] = [];
    if (asset.purchasedOn == null) missing.push("purchase date");
    if (asset.warrantyMonths == null) missing.push("warranty length");
    return {
      status: "unknown",
      reason: `Missing ${missing.join(" and ")}.`,
    };
  }

  const endsOn = addMonths(asset.purchasedOn, asset.warrantyMonths);
  const daysRemaining = daysBetween(today, endsOn);

  if (isBefore(endsOn, today)) {
    return {
      status: "expired",
      endsOn,
      daysRemaining,
      reason: `Warranty ended ${endsOn} (${Math.abs(daysRemaining)} days ago).`,
    };
  }

  if (daysRemaining <= soonDays) {
    return {
      status: "expiring-soon",
      endsOn,
      daysRemaining,
      reason:
        daysRemaining === 0
          ? `Warranty ends today (${endsOn}).`
          : `Warranty ends ${endsOn}, in ${daysRemaining} days.`,
    };
  }

  return {
    status: "active",
    endsOn,
    daysRemaining,
    reason: `Warranty active until ${endsOn} (${daysRemaining} days left).`,
  };
}