import { writeFileSync } from "node:fs";
import { createRoom, register, sendMessage } from "./benchmark.ts";

// Sequential-only probe against a already-running homeserver, for diagnosing
// the latency sawtooth. Records per-message latency + wall-clock offset.
const BASE = process.env.BASE ?? "http://localhost:8008";
const TOKEN = process.env.TOKEN || undefined;
const N = Number(process.env.NUM ?? 30000);

const reg = await register(
	BASE,
	`probe_${Date.now().toString(36)}`,
	"benchmarkpassword123",
	TOKEN,
);
const room = await createRoom(BASE, reg.access_token);

const pm: { i: number; t: number; lat: number }[] = [];
const start = performance.now();
for (let i = 0; i < N; i++) {
	const t = performance.now() - start;
	const lat = await sendMessage(BASE, reg.access_token, room, `seq msg ${i}`);
	pm.push({ i, t: Math.round(t * 100) / 100, lat: Math.round(lat * 100) / 100 });
	if (i % 5000 === 0) console.log(`${i}  lat ${lat.toFixed(1)}ms  t ${(t / 1000).toFixed(0)}s`);
}
writeFileSync("/tmp/probe.json", JSON.stringify({ n: N, per_message: pm }));
console.log(`done ${N}`);
