import type { JitoBundleStatus } from "../types.js";

export interface JitoClientOptions {
  blockEngineUrl: string;
  authToken?: string;
}

export interface JitoSendTransactionOptions {
  encoding?: "base64" | "base58";
  bundleOnly?: boolean;
}

export interface JitoSendBundleOptions {
  encoding?: "base64" | "base58";
}

interface JsonRpcEnvelope<T> {
  jsonrpc: "2.0";
  result?: T;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
  id: number;
}

export class JitoClient {
  private readonly blockEngineUrl: string;
  private readonly authToken?: string;

  constructor(options: JitoClientOptions) {
    this.blockEngineUrl = options.blockEngineUrl.replace(/\/$/, "");
    this.authToken = options.authToken;
  }

  async sendTransaction(
    transaction: string,
    options: JitoSendTransactionOptions = {}
  ): Promise<{ signature: string; bundleId?: string; raw: unknown }> {
    const response = await this.rpcWithHeaders<string>("/api/v1/transactions", "sendTransaction", [
      transaction,
      {
        encoding: options.encoding ?? "base64",
        bundleOnly: options.bundleOnly ?? false
      }
    ]);

    return {
      signature: response.result,
      bundleId: response.headers.get("x-bundle-id") ?? undefined,
      raw: response.raw
    };
  }

  async sendBundle(
    transactions: string[],
    options: JitoSendBundleOptions = {}
  ): Promise<{ bundleId: string; raw: unknown }> {
    const response = await this.rpcWithHeaders<string>("/api/v1/bundles", "sendBundle", [
      transactions,
      {
        encoding: options.encoding ?? "base64"
      }
    ]);

    return {
      bundleId: response.result,
      raw: response.raw
    };
  }

  async getBundleStatuses(bundleIds: string[]): Promise<JitoBundleStatus[]> {
    const response = await this.rpc<unknown>("/api/v1/bundles", "getBundleStatuses", [bundleIds]);
    const values = unwrapArray(response);

    return values.map((value) => {
      const status = value as Record<string, unknown>;
      return {
        bundleId: String(status.bundle_id ?? status.bundleId ?? ""),
        status: status.status ? String(status.status) : undefined,
        landedSlot: Number.isFinite(status.landed_slot) ? Number(status.landed_slot) : undefined,
        confirmationStatus: status.confirmation_status ? String(status.confirmation_status) : undefined,
        err: status.err
      };
    });
  }

  async getInflightBundleStatuses(bundleIds: string[]): Promise<JitoBundleStatus[]> {
    const response = await this.rpc<unknown>("/api/v1/bundles", "getInflightBundleStatuses", [bundleIds]);
    return unwrapArray(response).map((value) => {
      const status = value as Record<string, unknown>;
      return {
        bundleId: String(status.bundle_id ?? status.bundleId ?? ""),
        status: status.status ? String(status.status) : undefined,
        landedSlot: Number.isFinite(status.landed_slot) ? Number(status.landed_slot) : undefined,
        err: status.err
      };
    });
  }

  async getTipAccounts(): Promise<string[]> {
    const response = await this.rpc<unknown>("/api/v1/bundles", "getTipAccounts", []);
    return unwrapArray(response).map(String);
  }

  private async rpc<T>(path: string, method: string, params: unknown[]): Promise<T> {
    return (await this.rpcWithHeaders<T>(path, method, params)).result;
  }

  private async rpcWithHeaders<T>(
    path: string,
    method: string,
    params: unknown[]
  ): Promise<{ result: T; headers: Headers; raw: JsonRpcEnvelope<T> }> {
    const response = await fetch(`${this.blockEngineUrl}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(this.authToken ? { "x-jito-auth": this.authToken } : {})
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        params
      })
    });

    if (!response.ok) {
      throw new Error(`Jito ${method} failed with HTTP ${response.status}: ${await response.text()}`);
    }

    const body = (await response.json()) as JsonRpcEnvelope<T>;
    if (body.error) {
      throw new Error(`Jito ${method} failed: ${body.error.message}`);
    }

    if (body.result === undefined) {
      throw new Error(`Jito ${method} returned no result.`);
    }

    return {
      result: body.result,
      headers: response.headers,
      raw: body
    };
  }
}

function unwrapArray(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }

  if (value && typeof value === "object" && Array.isArray((value as { value?: unknown[] }).value)) {
    return (value as { value: unknown[] }).value;
  }

  return [];
}

