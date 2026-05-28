import type { Commitment } from "@solana/web3.js";
import type { RoutePlan, RuntimeContext, SendPath, TransactionIntent } from "../types.js";

const JITO_BUNDLE_LIMIT = 5;
const RECENT_BLOCKHASH_SOFT_LIMIT_SLOTS = 120;

export interface RoutePlannerOptions {
  defaultCommitment: Commitment;
  defaultTipLamports: number;
  maxTipLamports: number;
}

export function planRoute(
  intent: TransactionIntent,
  context: RuntimeContext,
  options: RoutePlannerOptions
): RoutePlan {
  const warnings: string[] = [];
  const txCount = intent.transactions.length;
  const requestedTip = chooseTipLamports(intent, context, options);
  const commitment = intent.desiredCommitment ?? options.defaultCommitment;

  if (txCount === 0) {
    return {
      path: "dry-run",
      tipLamports: 0,
      commitment,
      reason: "No signed transactions were provided.",
      warnings: ["Provide at least one base64 encoded signed transaction before sending."]
    };
  }

  if (context.blockhashAgeSlots && context.blockhashAgeSlots > RECENT_BLOCKHASH_SOFT_LIMIT_SLOTS) {
    warnings.push(
      `Blockhash age is ${context.blockhashAgeSlots} slots; refresh before submitting high-value transactions.`
    );
  }

  if (intent.mode !== "auto") {
    return honorExplicitMode(intent, context, options, requestedTip, commitment, warnings);
  }

  if (intent.atomic || txCount > 1) {
    if (!context.jitoAvailable) {
      warnings.push("Atomic bundle requested, but Jito is unavailable. Falling back to RPC is non-atomic.");
      return basePlan("rpc", requestedTip, commitment, "Jito unavailable; RPC fallback selected.", warnings);
    }

    if (txCount > JITO_BUNDLE_LIMIT) {
      warnings.push(`Jito bundles support up to ${JITO_BUNDLE_LIMIT} transactions; split this intent.`);
      return basePlan("dry-run", requestedTip, commitment, "Bundle is too large to submit safely.", warnings);
    }

    return basePlan(
      "jito-bundle",
      requestedTip,
      commitment,
      "Atomic or multi-transaction intent selected Jito bundle path.",
      warnings,
      "rpc"
    );
  }

  if (intent.priority === "urgent" && context.jitoAvailable) {
    const leaderClose = context.slotsUntilNextJitoLeader === undefined || context.slotsUntilNextJitoLeader <= 8;
    return basePlan(
      leaderClose ? "jito-transaction" : "rpc",
      requestedTip,
      commitment,
      leaderClose
        ? "Urgent single transaction and Jito leader window is close."
        : "Urgent transaction, but next Jito leader is not close; RPC path avoids waiting.",
      warnings,
      leaderClose ? "rpc" : "jito-transaction"
    );
  }

  return basePlan("rpc", requestedTip, commitment, "Single non-atomic intent selected standard RPC path.", warnings);
}

function honorExplicitMode(
  intent: TransactionIntent,
  context: RuntimeContext,
  options: RoutePlannerOptions,
  tipLamports: number,
  commitment: Commitment,
  warnings: string[]
): RoutePlan {
  const explicitPath = normalizeMode(intent.mode);

  if (explicitPath === "jito-bundle" && intent.transactions.length > JITO_BUNDLE_LIMIT) {
    warnings.push(`Jito bundles support up to ${JITO_BUNDLE_LIMIT} transactions.`);
    return basePlan("dry-run", tipLamports, commitment, "Explicit bundle request is too large.", warnings);
  }

  if (explicitPath !== "rpc" && explicitPath !== "dry-run" && !context.jitoAvailable) {
    warnings.push("Explicit Jito path requested, but Jito is unavailable.");
    return basePlan("dry-run", tipLamports, commitment, "Cannot send until Jito is configured.", warnings);
  }

  if (tipLamports > options.maxTipLamports) {
    warnings.push(`Requested tip exceeds MAX_TIP_LAMPORTS=${options.maxTipLamports}.`);
  }

  return basePlan(explicitPath, tipLamports, commitment, `Explicit ${explicitPath} path requested.`, warnings);
}

function chooseTipLamports(
  intent: TransactionIntent,
  context: RuntimeContext,
  options: RoutePlannerOptions
): number {
  const observed =
    intent.priority === "urgent"
      ? context.observedTipP75Lamports ?? context.observedTipP50Lamports
      : context.observedTipP50Lamports;

  const desired = Math.max(intent.maxTipLamports ?? 0, observed ?? options.defaultTipLamports);
  return Math.min(desired, options.maxTipLamports);
}

function normalizeMode(mode: TransactionIntent["mode"]): SendPath {
  if (mode === "auto") {
    return "dry-run";
  }

  return mode;
}

function basePlan(
  path: SendPath,
  tipLamports: number,
  commitment: Commitment,
  reason: string,
  warnings: string[],
  fallbackPath?: SendPath
): RoutePlan {
  return {
    path,
    tipLamports,
    commitment,
    reason,
    warnings,
    fallbackPath
  };
}

