/**
 * Render a digest as a Markdown report.
 *
 * The report is meant to be dropped into a note, a brain, or a job-site email:
 * a short summary line, then the things that need attention, grouped by
 * urgency. Pure function of the digest so it is trivial to test.
 */

import type { Digest } from "./digest";
import type { Asset } from "./types";

function money(cents: number | undefined): string {
  if (cents == null) return "";
  const dollars = (cents / 100).toFixed(2);
  return `$${dollars}`;
}

function assetLabel(asset: Asset): string {
  const bits = [asset.name];
  if (asset.location) bits.push(`(${asset.location})`);
  return bits.join(" ");
}

export function renderMarkdownReport(digest: Digest): string {
  const lines: string[] = [];
  const { counts } = digest;

  lines.push(`# Home base report — ${digest.today}`);
  lines.push("");
  lines.push(
    `${counts.assets} assets, ${counts.tasks} maintenance tasks, ` +
      `${counts.needsAttention} needing attention.`,
  );
  lines.push("");

  if (digest.overdueTasks.length > 0) {
    lines.push("## Overdue maintenance");
    for (const { task, info, asset } of digest.overdueTasks) {
      const where = asset ? ` — ${assetLabel(asset)}` : "";
      lines.push(`- [ ] ${task.name}${where}: ${info.reason}`);
    }
    lines.push("");
  }

  if (digest.expiringWarranties.length > 0) {
    lines.push("## Warranties expiring soon");
    for (const { asset, info } of digest.expiringWarranties) {
      lines.push(`- ${assetLabel(asset)}: ${info.reason}`);
    }
    lines.push("");
  }

  if (digest.dueSoonTasks.length > 0) {
    lines.push("## Maintenance due soon");
    for (const { task, info, asset } of digest.dueSoonTasks) {
      const where = asset ? ` — ${assetLabel(asset)}` : "";
      lines.push(`- [ ] ${task.name}${where}: ${info.reason}`);
    }
    lines.push("");
  }

  if (digest.expiredWarranties.length > 0) {
    lines.push("## Recently expired warranties");
    for (const { asset, info } of digest.expiredWarranties) {
      lines.push(`- ${assetLabel(asset)}: ${info.reason}`);
    }
    lines.push("");
  }

  if (digest.unknownWarranties.length > 0) {
    lines.push("## Missing warranty info");
    for (const asset of digest.unknownWarranties) {
      lines.push(`- ${assetLabel(asset)}: add purchase date and warranty length.`);
    }
    lines.push("");
  }

  if (counts.needsAttention === 0) {
    lines.push("Nothing needs attention. The house is happy.");
    lines.push("");
  }

  return lines.join("\n");
}