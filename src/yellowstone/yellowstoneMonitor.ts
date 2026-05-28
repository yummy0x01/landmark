import type { Commitment } from "@solana/web3.js";
import { nowIso } from "../utils/time.js";
import type { TimelineMark } from "../types.js";

export interface YellowstoneMonitorOptions {
  endpoint?: string;
  token?: string;
  commitment: Commitment;
}

export interface YellowstoneSlotEvent {
  slot: number;
  parent?: number;
  status?: string;
  at: string;
}

export class YellowstoneMonitor {
  private readonly endpoint?: string;
  private readonly token?: string;
  private readonly commitment: Commitment;

  constructor(options: YellowstoneMonitorOptions) {
    this.endpoint = options.endpoint;
    this.token = options.token;
    this.commitment = options.commitment;
  }

  isConfigured(): boolean {
    return Boolean(this.endpoint);
  }

  async createClient(): Promise<unknown> {
    if (!this.endpoint) {
      throw new Error("YELLOWSTONE_GRPC_ENDPOINT is not configured.");
    }

    const module = await import("@triton-one/yellowstone-grpc");
    const Client = (module as { default?: unknown }).default;

    if (typeof Client !== "function") {
      throw new Error("Unable to load @triton-one/yellowstone-grpc default client.");
    }

    return new (Client as new (endpoint: string, token?: string, options?: unknown) => unknown)(
      this.endpoint,
      this.token,
      {}
    );
  }

  markProcessed(signature: string, slot?: number): TimelineMark {
    return {
      stage: "processed",
      at: nowIso(),
      slot,
      source: "yellowstone",
      detail: `Yellowstone observed signature ${signature} at ${this.commitment} commitment.`
    };
  }

  describeSubscription(): Record<string, unknown> {
    return {
      slots: { slots: {} },
      transactions: {},
      blocks: {},
      blocksMeta: {},
      accounts: {},
      entry: {},
      commitment: this.commitment
    };
  }
}

