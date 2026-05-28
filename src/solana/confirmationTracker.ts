import { Connection } from "@solana/web3.js";
import type { Commitment } from "@solana/web3.js";
import { nowIso, sleep } from "../utils/time.js";
import type { LandingReport, LandingStage, SendPath, TimelineMark } from "../types.js";

export interface ConfirmationTrackerOptions {
  rpcUrl: string;
  commitment: Commitment;
  timeoutMs: number;
  pollIntervalMs?: number;
}

export class ConfirmationTracker {
  private readonly connection: Connection;
  private readonly timeoutMs: number;
  private readonly pollIntervalMs: number;

  constructor(options: ConfirmationTrackerOptions) {
    this.connection = new Connection(options.rpcUrl, options.commitment);
    this.timeoutMs = options.timeoutMs;
    this.pollIntervalMs = options.pollIntervalMs ?? 1_000;
  }

  async trackSignature(args: {
    intentId: string;
    signature: string;
    path: SendPath;
    submittedAt: string;
  }): Promise<LandingReport> {
    const marks: TimelineMark[] = [
      {
        stage: "submitted",
        at: args.submittedAt,
        source: "local",
        detail: `Submitted via ${args.path}`
      }
    ];

    const started = Date.now();
    let lastKnownStage: LandingStage = "submitted";

    while (Date.now() - started < this.timeoutMs) {
      const [status] = (await this.connection.getSignatureStatuses([args.signature], {
        searchTransactionHistory: false
      })).value;

      if (status?.confirmationStatus) {
        const stage = normalizeConfirmationStatus(status.confirmationStatus);
        if (!marks.some((mark) => mark.stage === stage)) {
          marks.push({
            stage,
            at: nowIso(),
            slot: status.slot,
            source: "rpc",
            detail: status.err ? `err=${JSON.stringify(status.err)}` : undefined
          });
        }

        lastKnownStage = status.err ? "failed" : stage;
        if (status.err || stage === "finalized") {
          break;
        }
      }

      await sleep(this.pollIntervalMs);
    }

    if (lastKnownStage === "submitted") {
      marks.push({
        stage: "expired",
        at: nowIso(),
        source: "local",
        detail: "Confirmation tracker timeout elapsed."
      });
      lastKnownStage = "expired";
    }

    return {
      intentId: args.intentId,
      signature: args.signature,
      path: args.path,
      marks,
      lastKnownStage
    };
  }
}

function normalizeConfirmationStatus(status: string): LandingStage {
  if (status === "processed" || status === "confirmed" || status === "finalized") {
    return status;
  }

  return "processed";
}

