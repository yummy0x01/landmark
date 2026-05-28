# Landmark Architecture

Landmark is split into five small layers:

1. Intent intake: signed base64 transactions plus routing requirements.
2. Route planner: chooses RPC, Jito transaction, Jito bundle, or dry-run.
3. Sender adapters: JSON-RPC Jito block engine and Solana RPC submission.
4. Observability: RPC confirmation polling and Yellowstone gRPC hooks.
5. Diagnosis: turns timing gaps and errors into operator actions.

The important design choice is that submission is not treated as success. Landmark separates `submitted`,
`processed`, `confirmed`, and `finalized` so teams can measure where landing latency or failure happens.

## Default Routing

- Atomic or multi-transaction intent: prefer Jito bundle.
- Urgent single transaction near a Jito leader: prefer Jito transaction with RPC fallback.
- Normal single transaction: prefer standard RPC.
- Missing credentials, oversized bundles, or stale blockhash warnings: dry-run or warn before sending.

## Failure Signals

- No processed signal: transaction likely dropped, stale, under-prioritized, or submitted through a weak RPC.
- Processed but not confirmed: wait before duplicate retrying.
- Blockhash age near TTL: rebuild and resign.
- Jito leader not close: use RPC fallback unless bundle atomicity matters.

