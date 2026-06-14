import { spawnSync } from "node:child_process";
import path from "node:path";

// Overnight Complement run: ALL servers, full suite, SERIAL (one test at a time).
//
// Why serial: running the full suite at high parallelism spins up hundreds of
// containers at once and starves tests on a single machine, flaking results.
// --serial (go test -p=1 -parallel=1) keeps only ~3 containers alive at a time.
//
// continuwuity uses the first-run-PATCHED image (its own Complement fork is a
// private repo, inaccessible). The patch (src/service/firstrun/mod.rs
// is_first_run -> false) lets it accept m.login.dummy registration, so it gets
// a real score instead of the registration-blocked ~1%.
//
// Results -> complement/data/compliance/<server>_<ts>.json (+ .log); the page
// generator picks the latest per server, so these serial runs supersede the old
// contended ones.

const here = import.meta.dirname;

console.log(
	`=== slow (serial) full Complement run: all servers, ${new Date().toISOString()} ===`,
);

const r = spawnSync(
	process.execPath,
	[path.join(here, "complement", "run.ts"), "--serial", "--timeout", "240m"],
	{ stdio: "inherit" },
);

console.log(`=== done: ${new Date().toISOString()} ===`);
process.exit(r.status ?? 1);
