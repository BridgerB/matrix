import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
	createRoom,
	register,
	runBenchmark,
	waitForServer,
} from "./benchmark.ts";

// Benchmark a LIVE, already-running homeserver over the network (no Docker
// lifecycle). Defaults target the strix node server on the OCI box.
const BASE_URL = process.env.MATRIX_URL ?? "http://129.153.101.92:8008";
const SERVER_NAME = process.env.SERVER_NAME ?? "strix (live · OCI)";
const PASSWORD = "benchmarkpassword123";
const NUM = Number(process.env.NUM ?? 10000);
const CONC = Number(process.env.CONC ?? 10);

// The live server rate-limits auth endpoints (429 M_LIMIT_EXCEEDED with
// retry_after_ms). Retry those, honoring the server's backoff hint.
async function withRetry<T>(fn: () => Promise<T>, label: string, max = 8): Promise<T> {
	for (let attempt = 0; ; attempt++) {
		try {
			return await fn();
		} catch (e) {
			const msg = String((e as Error)?.message ?? e);
			const limited = msg.includes("429") || msg.includes("M_LIMIT_EXCEEDED");
			if (limited && attempt < max) {
				const hint = msg.match(/retry_after_ms"?:\s*(\d+)/);
				const wait = hint ? Number(hint[1]) + 250 : 2000 * (attempt + 1);
				console.log(`  ${label}: rate-limited, waiting ${wait}ms (attempt ${attempt + 1})`);
				await new Promise((r) => setTimeout(r, wait));
				continue;
			}
			throw e;
		}
	}
}

// Auth is the rate-limited path, so register exactly ONCE: reuse a token passed
// via MATRIX_TOKEN if present, otherwise register a single user and cache the
// token to disk so reruns don't touch the register endpoint again. Each phase
// gets a fresh empty room so the concurrent phase doesn't inherit the
// sequential phase's messages.
const TOKEN_CACHE = path.join(import.meta.dirname, "data", ".bench-token");
let sharedToken: string | null =
	process.env.MATRIX_TOKEN ||
	(existsSync(TOKEN_CACHE) ? readFileSync(TOKEN_CACHE, "utf8").trim() : null);

async function prepare() {
	if (!sharedToken) {
		const uname = `bench_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
		const reg = await withRetry(() => register(BASE_URL, uname, PASSWORD), "register");
		sharedToken = reg.access_token;
		mkdirSync(path.dirname(TOKEN_CACHE), { recursive: true });
		writeFileSync(TOKEN_CACHE, sharedToken);
		console.log(`registered ${uname}; cached token`);
	}
	const roomId = await withRetry(() => createRoom(BASE_URL, sharedToken!), "createRoom");
	return { accessToken: sharedToken, roomId };
}

console.log(`Target: ${BASE_URL}  (${NUM} messages, concurrency ${CONC})`);
await waitForServer(BASE_URL);

const result = await runBenchmark({
	serverName: SERVER_NAME,
	baseUrl: BASE_URL,
	numMessages: NUM,
	concurrency: CONC,
	prepare,
});

const dir = path.join(import.meta.dirname, "data");
mkdirSync(dir, { recursive: true });
const ts = result.timestamp.replace(/[:.]/g, "-");
const file = path.join(dir, `live_${ts}.json`);
writeFileSync(file, JSON.stringify(result, null, 2));
console.log(`\nwrote ${file}`);
