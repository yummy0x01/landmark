import { loadConfig, type LandmarkConfig } from "./config.js";
import { JitoClient } from "./jito/jitoClient.js";
import { planRoute } from "./router/routePlanner.js";
import { analyzeLandingFailure } from "./router/failureAnalyzer.js";
import { ConfirmationTracker } from "./solana/confirmationTracker.js";
import { RpcSender } from "./solana/rpcSender.js";
import { nowIso } from "./utils/time.js";
import type { LandingReport, RuntimeContext, SendReceipt, TransactionIntent } from "./types.js";

export class Landmark {
  private readonly config: LandmarkConfig;
  private readonly jito: JitoClient;
  private readonly rpc: RpcSender;
  private readonly tracker: ConfirmationTracker;

  constructor(config: LandmarkConfig = loadConfig()) {
    this.config = config;
    this.jito = new JitoClient({
      blockEngineUrl: config.jitoBlockEngineUrl,
      authToken: config.jitoAuthToken
    });
    this.rpc = new RpcSender({
      rpcUrl: config.solanaRpcUrl,
      commitment: config.defaultCommitment
    });
    this.tracker = new ConfirmationTracker({
      rpcUrl: config.solanaRpcUrl,
      commitment: config.defaultCommitment,
      timeoutMs: config.confirmationTimeoutMs
    });
  }

  plan(intent: TransactionIntent, context: RuntimeContext) {
    return planRoute(intent, context, {
      defaultCommitment: this.config.defaultCommitment,
      defaultTipLamports: this.config.defaultTipLamports,
      maxTipLamports: this.config.maxTipLamports
    });
  }

  async send(intent: TransactionIntent, context: RuntimeContext): Promise<SendReceipt> {
    const plan = this.plan(intent, context);
    const submittedAt = nowIso();

    if (plan.path === "dry-run") {
      return {
        intentId: intent.id,
        path: "dry-run",
        submittedAt,
        rawResponse: plan
      };
    }

    if (plan.path === "jito-bundle") {
      const result = await this.jito.sendBundle(intent.transactions);
      return {
        intentId: intent.id,
        path: plan.path,
        bundleId: result.bundleId,
        submittedAt,
        rawResponse: result.raw
      };
    }

    if (plan.path === "jito-transaction") {
      const result = await this.jito.sendTransaction(intent.transactions[0]);
      return {
        intentId: intent.id,
        path: plan.path,
        signature: result.signature,
        bundleId: result.bundleId,
        submittedAt,
        rawResponse: result.raw
      };
    }

    const signature = await this.rpc.sendBase64Transaction(intent.transactions[0]);
    return {
      intentId: intent.id,
      path: plan.path,
      signature,
      submittedAt
    };
  }

  async track(receipt: SendReceipt): Promise<LandingReport> {
    if (!receipt.signature) {
      return {
        intentId: receipt.intentId,
        bundleId: receipt.bundleId,
        path: receipt.path,
        marks: [
          {
            stage: "submitted",
            at: receipt.submittedAt,
            source: "local",
            detail: receipt.bundleId
              ? "Bundle submitted. Use Jito bundle status tracking for full landing detail."
              : "No signature available to track."
          }
        ],
        lastKnownStage: "submitted"
      };
    }

    return this.tracker.trackSignature({
      intentId: receipt.intentId,
      signature: receipt.signature,
      path: receipt.path,
      submittedAt: receipt.submittedAt
    });
  }

  diagnose(report: LandingReport, context: RuntimeContext) {
    return analyzeLandingFailure(report, context);
  }
}

