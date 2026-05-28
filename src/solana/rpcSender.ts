import { Connection } from "@solana/web3.js";
import type { Commitment } from "@solana/web3.js";

export interface RpcSenderOptions {
  rpcUrl: string;
  commitment: Commitment;
}

export class RpcSender {
  private readonly connection: Connection;

  constructor(options: RpcSenderOptions) {
    this.connection = new Connection(options.rpcUrl, options.commitment);
  }

  async sendBase64Transaction(
    transaction: string,
    options: {
      skipPreflight?: boolean;
      maxRetries?: number;
    } = {}
  ): Promise<string> {
    return this.connection.sendRawTransaction(Buffer.from(transaction, "base64"), {
      skipPreflight: options.skipPreflight ?? false,
      maxRetries: options.maxRetries ?? 3
    });
  }

  getConnection(): Connection {
    return this.connection;
  }
}

