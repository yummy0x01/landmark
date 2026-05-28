# Landmark

A smart transaction landing stack for Solana and Jito.

Landmark is built for the Superteam Advanced Infrastructure Challenge. The goal is not only to send
transactions, but to make transaction landing measurable, explainable, and adaptive.

## What It Does

- Routes signed transactions through RPC, Jito transactions, or Jito bundles.
- Uses an explicit route plan so operators know why a path was selected.
- Tracks submission and confirmation timelines.
- Provides failure diagnosis for stale blockhashes, missing processed signals, slow confirmations, and weak Jito leader timing.
- Includes a Yellowstone gRPC monitor wrapper so processed-stage observations can be added without changing the core API.
- Ships with an offline demo for judges who do not have private RPC/Jito credentials.

## Quick Start

```bash
npm install
npm run demo
npm run test
```

Copy `.env.example` to `.env` and fill in your RPC, Jito, and Yellowstone credentials when testing live.

## CLI

```bash
npm run dev -- diagnose
npm run dev -- demo
npm run dev -- route --tx-file ./signed-transactions.txt --atomic --priority urgent
npm run dev -- send --tx-file ./signed-transactions.txt --atomic --priority urgent
npm run dev -- watch --signature <signature>
```

## Challenge Questions

### What does the delta between `processed_at` and `confirmed_at` tell us?

It tells us how long the transaction spent between first validator processing and supermajority confirmation.
A small delta suggests healthy propagation and voting. A large delta can reveal congestion, fork risk,
RPC observation lag, or a transaction that landed on a fork that did not quickly gather votes.

### Why should you never fetch a fresh blockhash at `finalized` for speed-sensitive sends?

`finalized` gives the safest rooted view, but it is older than `processed` and `confirmed`. A transaction
signed with an older blockhash has less time left before expiry, which can make high-speed sends fail
for avoidable reasons. Landmark treats blockhash age as an operational risk.

### What happens if the Jito leader skips their slot?

A bundle aimed at that leader can miss its intended landing window. Landmark exposes leader-window context
and keeps RPC as a fallback for urgent single transactions where atomic bundle execution is not required.

### When should we use Jito bundles instead of normal RPC?

Use bundles when multiple transactions must execute atomically, ordering matters, or revert protection is
more important than generic propagation. Use normal RPC for simple single-transaction flows where broad
propagation and lower complexity are better.

## Project Shape

- `src/router`: route selection and failure analysis.
- `src/jito`: Jito block engine JSON-RPC adapter.
- `src/solana`: Solana RPC sender and confirmation tracker.
- `src/yellowstone`: Yellowstone gRPC integration point.
- `src/cli`: runnable operator interface.
- `tests`: core routing and diagnosis tests.

## Why Landmark Is Different

Most demos stop at `sendTransaction` or `sendBundle`. Landmark treats sending as the start of the lifecycle.
It shows the path chosen, measures landing stages, and explains what to do when a transaction does not land.

