import "dotenv/config";
import { z } from "zod";

export const configSchema = z.object({
  solanaRpcUrl: z.string().url(),
  solanaWsUrl: z.string().url().optional(),
  jitoBlockEngineUrl: z.string().url(),
  jitoAuthToken: z.string().optional(),
  yellowstoneGrpcEndpoint: z.string().optional(),
  yellowstoneGrpcToken: z.string().optional(),
  defaultCommitment: z.enum(["processed", "confirmed", "finalized"]).default("confirmed"),
  defaultTipLamports: z.coerce.number().int().nonnegative().default(10_000),
  maxTipLamports: z.coerce.number().int().nonnegative().default(250_000),
  confirmationTimeoutMs: z.coerce.number().int().positive().default(45_000)
});

export type LandmarkConfig = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): LandmarkConfig {
  return configSchema.parse({
    solanaRpcUrl: env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com",
    solanaWsUrl: env.SOLANA_WS_URL,
    jitoBlockEngineUrl: env.JITO_BLOCK_ENGINE_URL ?? "https://mainnet.block-engine.jito.wtf",
    jitoAuthToken: emptyToUndefined(env.JITO_AUTH_TOKEN),
    yellowstoneGrpcEndpoint: emptyToUndefined(env.YELLOWSTONE_GRPC_ENDPOINT),
    yellowstoneGrpcToken: emptyToUndefined(env.YELLOWSTONE_GRPC_TOKEN),
    defaultCommitment: env.DEFAULT_COMMITMENT ?? "confirmed",
    defaultTipLamports: env.DEFAULT_TIP_LAMPORTS ?? "10000",
    maxTipLamports: env.MAX_TIP_LAMPORTS ?? "250000",
    confirmationTimeoutMs: env.CONFIRMATION_TIMEOUT_MS ?? "45000"
  });
}

function emptyToUndefined(value: string | undefined): string | undefined {
  return value && value.trim().length > 0 ? value : undefined;
}

