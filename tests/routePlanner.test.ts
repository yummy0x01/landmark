import { expect, it } from "vitest";
import { planRoute } from "../src/router/routePlanner.js";
import type { RuntimeContext, TransactionIntent } from "../src/types.js";

const options = {
  defaultCommitment: "confirmed" as const,
  defaultTipLamports: 10_000,
  maxTipLamports: 250_000
};

const context: RuntimeContext = {
  rpcAvailable: true,
  jitoAvailable: true,
  yellowstoneAvailable: true,
  slotsUntilNextJitoLeader: 3,
  observedTipP50Lamports: 25_000,
  observedTipP75Lamports: 75_000
};

it("routes atomic multi-transaction intents through Jito bundles", () => {
  const intent: TransactionIntent = {
    id: "atomic",
    transactions: ["a", "b"],
    mode: "auto",
    atomic: true,
    priority: "urgent"
  };

  expect(planRoute(intent, context, options).path).toBe("jito-bundle");
});

it("falls back to dry-run when bundle size exceeds Jito limit", () => {
  const intent: TransactionIntent = {
    id: "too-large",
    transactions: ["1", "2", "3", "4", "5", "6"],
    mode: "jito-bundle",
    atomic: true,
    priority: "normal"
  };

  const plan = planRoute(intent, context, options);
  expect(plan.path).toBe("dry-run");
  expect(plan.warnings[0]).toContain("up to 5");
});

it("uses RPC for normal single-transaction intents", () => {
  const intent: TransactionIntent = {
    id: "single",
    transactions: ["a"],
    mode: "auto",
    atomic: false,
    priority: "normal"
  };

  expect(planRoute(intent, context, options).path).toBe("rpc");
});

