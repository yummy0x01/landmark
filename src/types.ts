import type { Commitment } from "@solana/web3.js";

export type Priority = "low" | "normal" | "urgent";

export type SendMode =
  | "auto"
  | "rpc"
  | "jito-transaction"
  | "jito-bundle"
  | "dry-run";

export type SendPath = "rpc" | "jito-transaction" | "jito-bundle" | "dry-run";

export type LandingStage =
  | "created"
  | "submitted"
  | "processed"
  | "confirmed"
  | "finalized"
  | "expired"
  | "failed";

export interface TransactionIntent {
  id: string;
  transactions: string[];
  mode: SendMode;
  atomic: boolean;
  priority: Priority;
  maxTipLamports?: number;
  desiredCommitment?: Commitment;
  expiresAtSlot?: number;
  memo?: string;
}

export interface RuntimeContext {
  rpcAvailable: boolean;
  jitoAvailable: boolean;
  yellowstoneAvailable: boolean;
  slotsUntilNextJitoLeader?: number;
  currentSlot?: number;
  observedTipP50Lamports?: number;
  observedTipP75Lamports?: number;
  observedTipP95Lamports?: number;
  blockhashAgeSlots?: number;
}

export interface RoutePlan {
  path: SendPath;
  tipLamports: number;
  commitment: Commitment;
  reason: string;
  warnings: string[];
  fallbackPath?: SendPath;
}

export interface SendReceipt {
  intentId: string;
  path: SendPath;
  signature?: string;
  bundleId?: string;
  submittedAt: string;
  rawResponse?: unknown;
}

export interface TimelineMark {
  stage: LandingStage;
  at: string;
  slot?: number;
  source: "rpc" | "yellowstone" | "jito" | "local";
  detail?: string;
}

export interface LandingReport {
  intentId: string;
  signature?: string;
  bundleId?: string;
  path: SendPath;
  marks: TimelineMark[];
  lastKnownStage: LandingStage;
  error?: string;
}

export interface Diagnosis {
  severity: "info" | "warning" | "critical";
  code: string;
  title: string;
  detail: string;
  action: string;
}

export interface JitoBundleStatus {
  bundleId: string;
  status?: string;
  landedSlot?: number;
  confirmationStatus?: string;
  err?: unknown;
}

