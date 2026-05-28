#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { Command } from "commander";
import chalk from "chalk";
import { loadConfig } from "../config.js";
import { Landmark } from "../landmark.js";
import { analyzeLandingFailure } from "../router/failureAnalyzer.js";
import { planRoute } from "../router/routePlanner.js";
import type { LandingReport, RuntimeContext, TransactionIntent } from "../types.js";
import { nowIso } from "../utils/time.js";

const program = new Command();

program
  .name("landmark")
  .description("Smart transaction landing stack for Solana and Jito.")
  .version("0.1.0");

program
  .command("diagnose")
  .description("Validate local Landmark configuration.")
  .action(() => {
    const config = loadConfig();
    printJson({
      ok: true,
      rpc: maskUrl(config.solanaRpcUrl),
      jito: maskUrl(config.jitoBlockEngineUrl),
      yellowstoneConfigured: Boolean(config.yellowstoneGrpcEndpoint),
      defaultCommitment: config.defaultCommitment,
      defaultTipLamports: config.defaultTipLamports,
      maxTipLamports: config.maxTipLamports
    });
  });

program
  .command("route")
  .description("Explain which send path Landmark would choose.")
  .option("--tx <base64>", "single base64 signed transaction")
  .option("--tx-file <path>", "file containing one base64 transaction per line")
  .option("--atomic", "require all transactions to land atomically")
  .option("--mode <mode>", "auto, rpc, jito-transaction, jito-bundle, dry-run", "auto")
  .option("--priority <priority>", "low, normal, urgent", "normal")
  .option("--leader-slots <slots>", "slots until next Jito leader")
  .option("--blockhash-age <slots>", "approximate recent blockhash age in slots")
  .action((options) => {
    const config = loadConfig();
    const intent = buildIntent(options);
    const context = buildContext(config, options);
    const plan = planRoute(intent, context, {
      defaultCommitment: config.defaultCommitment,
      defaultTipLamports: config.defaultTipLamports,
      maxTipLamports: config.maxTipLamports
    });

    printJson({ intent, context, plan });
  });

program
  .command("send")
  .description("Send signed transaction(s) through the selected Landmark path.")
  .requiredOption("--tx-file <path>", "file containing one base64 transaction per line")
  .option("--atomic", "require all transactions to land atomically")
  .option("--mode <mode>", "auto, rpc, jito-transaction, jito-bundle, dry-run", "auto")
  .option("--priority <priority>", "low, normal, urgent", "normal")
  .option("--dry-run", "only print the selected route")
  .action(async (options) => {
    const config = loadConfig();
    const landmark = new Landmark(config);
    const intent = buildIntent({
      ...options,
      mode: options.dryRun ? "dry-run" : options.mode
    });
    const context = buildContext(config, options);

    const receipt = await landmark.send(intent, context);
    printJson(receipt);
  });

program
  .command("watch")
  .description("Track a signature until it confirms, finalizes, fails, or times out.")
  .requiredOption("--signature <signature>", "transaction signature")
  .option("--intent-id <id>", "intent identifier", "manual-watch")
  .option("--path <path>", "rpc, jito-transaction, or jito-bundle", "rpc")
  .action(async (options) => {
    const landmark = new Landmark(loadConfig());
    const report = await landmark.track({
      intentId: options.intentId,
      signature: options.signature,
      path: options.path,
      submittedAt: nowIso()
    });

    printJson(report);
  });

program
  .command("demo")
  .description("Run an offline demo of routing, timing, and failure diagnosis.")
  .action(() => {
    const config = loadConfig();
    const intent: TransactionIntent = {
      id: "demo-arb-atomic",
      transactions: ["BASE64_SIGNED_TX_A", "BASE64_SIGNED_TX_B"],
      mode: "auto",
      atomic: true,
      priority: "urgent",
      maxTipLamports: 80_000,
      memo: "Atomic two-leg settlement demo"
    };
    const context: RuntimeContext = {
      rpcAvailable: true,
      jitoAvailable: true,
      yellowstoneAvailable: false,
      slotsUntilNextJitoLeader: 3,
      observedTipP50Lamports: 30_000,
      observedTipP75Lamports: 75_000,
      blockhashAgeSlots: 42
    };
    const plan = planRoute(intent, context, {
      defaultCommitment: config.defaultCommitment,
      defaultTipLamports: config.defaultTipLamports,
      maxTipLamports: config.maxTipLamports
    });
    const report: LandingReport = {
      intentId: intent.id,
      path: plan.path,
      bundleId: "demo-bundle-id",
      marks: [
        {
          stage: "submitted",
          at: new Date(Date.now() - 18_000).toISOString(),
          source: "local",
          detail: "Demo bundle submitted."
        }
      ],
      lastKnownStage: "submitted"
    };

    printJson({
      intent,
      plan,
      diagnoses: analyzeLandingFailure(report, context)
    });
  });

program.parseAsync(process.argv).catch((error) => {
  console.error(chalk.red(error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
});

function buildIntent(options: Record<string, unknown>): TransactionIntent {
  const transactions = getTransactions(options);
  return {
    id: `intent-${Date.now()}`,
    transactions,
    mode: String(options.mode ?? "auto") as TransactionIntent["mode"],
    atomic: Boolean(options.atomic),
    priority: String(options.priority ?? "normal") as TransactionIntent["priority"]
  };
}

function getTransactions(options: Record<string, unknown>): string[] {
  if (typeof options.tx === "string") {
    return [options.tx];
  }

  if (typeof options.txFile === "string") {
    return readFileSync(options.txFile, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  return [];
}

function buildContext(config: ReturnType<typeof loadConfig>, options: Record<string, unknown>): RuntimeContext {
  return {
    rpcAvailable: true,
    jitoAvailable: Boolean(config.jitoBlockEngineUrl),
    yellowstoneAvailable: Boolean(config.yellowstoneGrpcEndpoint),
    slotsUntilNextJitoLeader:
      typeof options.leaderSlots === "string" ? Number.parseInt(options.leaderSlots, 10) : undefined,
    blockhashAgeSlots:
      typeof options.blockhashAge === "string" ? Number.parseInt(options.blockhashAge, 10) : undefined
  };
}

function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

function maskUrl(value: string): string {
  const parsed = new URL(value);
  return `${parsed.protocol}//${parsed.host}`;
}

