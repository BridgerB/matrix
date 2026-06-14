# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A benchmark harness that measures Matrix homeserver message-sending throughput. Each server is run in Docker under identical resource limits (2 CPU / 4GB RAM), then driven through the standard Matrix Client-Server API: register → login → create room → send N messages sequentially → send N messages concurrently across M workers. Each phase records per-message latency, and the full result (including per-message data) is written as JSON to `data/` (gitignored).

## Commands

```sh
node main.ts                                  # benchmark all servers in the SERVERS array
node main.ts conduit tuwunel                  # benchmark specific servers (positional args)
node main.ts --num-messages 1000 --concurrency 20   # override defaults (500 / 10)

npm run lint        # biome check .
npm run format      # biome format --write .
npm run typecheck   # tsc --noEmit
```

Requires Docker and Node.js 24+ (Node runs the `.ts` files directly via native TypeScript stripping — there is no build step). `flake.nix` provides a dev shell with `nodejs_24`. CI (`.github/workflows/benchmark.yml`) is `workflow_dispatch`-only and runs `npx tsx main.ts`.

There is no test suite — the project *is* a benchmark runner.

## Architecture

Two source files do all the work:

- **`main.ts`** — orchestrator. Owns the `SERVERS: ServerConfig[]` array, which is the single source of truth for what can be benchmarked. For each server it: `stop()` (clean slate) → `start()` (`docker compose up -d --build`) → optional `postStart()` → run the benchmark → `stop()` again in a `finally`. Every server is expected to expose Matrix on `http://localhost:8008`, so servers run **one at a time**, never concurrently.
- **`benchmark.ts`** — the protocol client and measurement logic. Pure `fetch` against the Matrix C-S API, plus latency/throughput stats (`computeStats`). `runBenchmark` is the entry point; `register` handles Matrix user-interactive auth (UIA) flow stages generically, including registration-token and dummy-auth fallbacks.

### Per-server quirks live in `main.ts`, not in config files

The `dockerServer()` factory takes optional `preStart`, `postStart`, and `registrationToken` hooks. These encode setup that differs per homeserver:

- **synapse** — `preStart` runs `synapse generate` to create the signing key before first boot.
- **dendrite** — `preStart` generates `matrix_key.pem` via the dendrite image if missing.
- **continuwuity** — `postStart` scrapes the registration token out of container logs (with ANSI-escape-tolerant regex) because it's generated at runtime.

When adding a server, add an entry to the `SERVERS` array **and** create `servers/<name>/docker-compose.yml` mapping the server's Matrix port to host `8008` with the 2-CPU / 4GB limits.

### `servers/` vs the SERVERS array

The `SERVERS` array in `main.ts`, not the `servers/` directory listing, determines what runs. It includes the five reference homeservers (synapse, conduit, continuwuity, tuwunel, dendrite) plus the local `strix-*` backends (memory / sqlite / postgres / mysql). Some compose dirs (e.g. `strix-sqlite-durable`) exist but aren't wired into the array, so `node main.ts` won't run them.

The reference servers pull prebuilt Docker images; the `strix-*` backends **build from a local checkout** — their compose `build.context` points at an absolute path (`/Users/bridger/Developer/matrix-server-node`), so those entries are machine-specific.

### `upstream/`

Git submodules of each homeserver's actual source (Synapse, Dendrite, Conduit, Continuwuity, Tuwunel, Telodendria, strix). These are reference sources only — the reference benchmarks pull prebuilt Docker images, not these trees. Both `tsconfig.json` and `biome.json` exclude `upstream/` and the data dirs.

## Conventions

- Biome with **tab** indentation (`biome.json`); `noControlCharactersInRegex` is off (needed for the continuwuity log-scraping regex).
- TypeScript is strict, ESM (`nodenext`), with `allowImportingTsExtensions` — imports use explicit `.ts` extensions.
- Result files are named `<server>_<timestamp>.json`.
