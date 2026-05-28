import { elapsedMs, nowIso } from "../utils/time.js";
import type { Diagnosis, LandingReport, RuntimeContext } from "../types.js";

const BLOCKHASH_TTL_SLOTS = 150;

export function analyzeLandingFailure(
  report: LandingReport,
  context: RuntimeContext,
  checkedAt: string = nowIso()
): Diagnosis[] {
  const diagnoses: Diagnosis[] = [];
  const submitted = report.marks.find((mark) => mark.stage === "submitted");
  const processed = report.marks.find((mark) => mark.stage === "processed");
  const confirmed = report.marks.find((mark) => mark.stage === "confirmed");
  const finalized = report.marks.find((mark) => mark.stage === "finalized");

  if (submitted && !processed && elapsedMs(submitted.at, checkedAt) > 15_000) {
    diagnoses.push({
      severity: "warning",
      code: "NO_PROCESSED_SIGNAL",
      title: "No processed signal observed",
      detail: "The transaction was submitted, but neither Yellowstone nor RPC has observed it as processed.",
      action: "Check blockhash freshness, RPC health, Jito availability, and whether the transaction was dropped."
    });
  }

  if (processed && !confirmed && elapsedMs(processed.at, checkedAt) > 20_000) {
    diagnoses.push({
      severity: "warning",
      code: "PROCESSED_NOT_CONFIRMED",
      title: "Processed but not confirmed",
      detail: "A validator processed the transaction, but it has not received a supermajority confirmation yet.",
      action: "Keep watching before retrying; an early duplicate can create noisy status and priority-fee waste."
    });
  }

  if (context.blockhashAgeSlots && context.blockhashAgeSlots >= BLOCKHASH_TTL_SLOTS) {
    diagnoses.push({
      severity: "critical",
      code: "BLOCKHASH_EXPIRED",
      title: "Recent blockhash is probably expired",
      detail: `Observed blockhash age is ${context.blockhashAgeSlots} slots, near or beyond the usual TTL window.`,
      action: "Rebuild and resign the transaction with a fresh blockhash before resubmitting."
    });
  }

  if (report.path.startsWith("jito") && context.slotsUntilNextJitoLeader !== undefined) {
    if (context.slotsUntilNextJitoLeader > 16) {
      diagnoses.push({
        severity: "info",
        code: "JITO_LEADER_NOT_CLOSE",
        title: "Next Jito leader is not close",
        detail: `The next observed Jito leader is ${context.slotsUntilNextJitoLeader} slots away.`,
        action: "Use normal RPC fallback for urgent single transactions unless atomic bundle execution is required."
      });
    }
  }

  if (report.error) {
    diagnoses.push({
      severity: "critical",
      code: "SEND_ERROR",
      title: "Sender returned an error",
      detail: report.error,
      action: "Inspect transaction simulation logs and account locks, then choose retry or rebuild based on the error."
    });
  }

  if (finalized) {
    diagnoses.push({
      severity: "info",
      code: "FINALIZED",
      title: "Transaction finalized",
      detail: "The transaction reached the strongest commitment level tracked by Landmark.",
      action: "No retry needed."
    });
  } else if (confirmed) {
    diagnoses.push({
      severity: "info",
      code: "CONFIRMED",
      title: "Transaction confirmed",
      detail: "The transaction reached supermajority confirmation.",
      action: "Wait for finalization only if your application requires rooted state."
    });
  }

  return diagnoses;
}

