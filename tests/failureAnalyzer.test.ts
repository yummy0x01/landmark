import { describe, expect, it } from "vitest";
import { analyzeLandingFailure } from "../src/router/failureAnalyzer.js";
import type { LandingReport, RuntimeContext } from "../src/types.js";

describe("analyzeLandingFailure", () => {
  it("flags submitted transactions with no processed signal", () => {
    const report: LandingReport = {
      intentId: "stuck",
      path: "rpc",
      marks: [
        {
          stage: "submitted",
          at: "2026-01-01T00:00:00.000Z",
          source: "local"
        }
      ],
      lastKnownStage: "submitted"
    };
    const context: RuntimeContext = {
      rpcAvailable: true,
      jitoAvailable: true,
      yellowstoneAvailable: false
    };

    const diagnoses = analyzeLandingFailure(report, context, "2026-01-01T00:00:20.000Z");
    expect(diagnoses.some((diagnosis) => diagnosis.code === "NO_PROCESSED_SIGNAL")).toBe(true);
  });
});

