import { execSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runComplement } from "./gotest.ts";
import { type ComplianceServer, SERVERS } from "./images.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const DEFAULT_COMPLEMENT_DIR = path.join(ROOT, "upstream", "complement");
const DEFAULT_OUT_DIR = path.join(import.meta.dirname, "data", "compliance");

interface Args {
	serverNames: string[];
	timeoutGo: string;
	runRegex?: string;
	buildOnly: boolean;
	debug: boolean;
	serial: boolean;
	complementDir: string; // which Complement checkout to run (vanilla or a fork)
	outDir: string; // where to write results
}

function parseArgs(): Args {
	const argv = process.argv.slice(2);
	const a: Args = {
		serverNames: [],
		timeoutGo: "60m",
		buildOnly: false,
		debug: false,
		serial: false,
		complementDir: DEFAULT_COMPLEMENT_DIR,
		outDir: DEFAULT_OUT_DIR,
	};
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--timeout" && argv[i + 1]) a.timeoutGo = argv[++i];
		else if (arg === "--run" && argv[i + 1]) a.runRegex = argv[++i];
		else if (arg === "--complement" && argv[i + 1]) a.complementDir = argv[++i];
		else if (arg === "--out" && argv[i + 1]) a.outDir = argv[++i];
		else if (arg === "--build-only") a.buildOnly = true;
		else if (arg === "--debug") a.debug = true;
		else if (arg === "--serial") a.serial = true;
		else if (!arg.startsWith("--")) a.serverNames.push(arg);
	}
	return a;
}

// "60m" / "90s" / "2h" -> ms (for the wall-clock kill, with a buffer added later)
function goDurationMs(d: string): number {
	const m = d.match(/^(\d+)(ms|s|m|h)$/);
	if (!m) return 60 * 60_000;
	const n = Number(m[1]);
	const unit = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[m[2]] ?? 60_000;
	return n * unit;
}

function sweepComplementContainers() {
	try {
		execSync(
			`docker rm -f $(docker ps -aq --filter "name=complement") 2>/dev/null`,
			{ stdio: "ignore" },
		);
	} catch {
		/* nothing to sweep */
	}
}

type Status = "ok" | "build_failed" | "error";

function writeSummary(
	outDir: string,
	server: ComplianceServer,
	timestamp: string,
	body: Record<string, unknown> & { status: Status },
) {
	const file = path.join(outDir, `${server.name}_${timestamp}.json`);
	writeFileSync(
		file,
		`${JSON.stringify({ server_name: server.name, image: server.image, timestamp: new Date().toISOString(), ...body }, null, 2)}\n`,
	);
	console.log(`  summary -> ${file}`);
}

async function main() {
	const args = parseArgs();
	const COMPLEMENT_DIR = args.complementDir;
	const OUT_DIR = args.outDir;

	if (!existsSync(path.join(COMPLEMENT_DIR, "go.mod"))) {
		console.error(
			`Complement not found at ${COMPLEMENT_DIR}.\nRun:\n  git submodule add https://github.com/matrix-org/complement upstream/complement`,
		);
		process.exit(1);
	}

	const servers =
		args.serverNames.length > 0
			? SERVERS.filter((s) => args.serverNames.includes(s.name))
			: SERVERS;
	if (servers.length === 0) {
		console.error(
			`No matching servers. Available: ${SERVERS.map((s) => s.name).join(", ")}`,
		);
		process.exit(1);
	}

	mkdirSync(OUT_DIR, { recursive: true });
	const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
	const wallTimeoutMs = goDurationMs(args.timeoutGo) + 10 * 60_000;

	console.log("Matrix Complement compliance");
	console.log(`  Servers: ${servers.map((s) => s.name).join(", ")}`);
	console.log(
		`  go timeout: ${args.timeoutGo}${args.buildOnly ? "  (build-only)" : ""}`,
	);
	if (args.runRegex) console.log(`  -run ${args.runRegex}`);
	console.log();

	const summary: { name: string; line: string }[] = [];

	for (const server of servers) {
		console.log("=".repeat(60));
		console.log(` ${server.name}${server.slow ? "  (slow build)" : ""}`);
		console.log("=".repeat(60));

		// 1. ensure the Complement base image
		try {
			server.ensureImage();
		} catch (e) {
			console.error(`Image build/pull failed for ${server.name}:`, e);
			writeSummary(OUT_DIR, server, timestamp, {
				status: "build_failed",
				error: String(e),
			});
			summary.push({ name: server.name, line: "BUILD FAILED" });
			continue;
		}

		if (args.buildOnly) {
			summary.push({ name: server.name, line: "image OK (build-only)" });
			console.log();
			continue;
		}

		// 2. run Complement
		try {
			const result = await runComplement({
				complementDir: COMPLEMENT_DIR,
				image: server.image,
				timeoutGo: args.timeoutGo,
				runRegex: args.runRegex,
				tags: server.tags,
				skip: server.skip,
				serial: args.serial,
				wallTimeoutMs,
				debug: args.debug,
			});

			const logFile = `${server.name}_${timestamp}.log`;
			writeFileSync(path.join(OUT_DIR, logFile), result.raw);

			// non-zero exit with zero parsed failures => infra/timeout, not real fails
			const infraError = result.exitCode !== 0 && result.summary.failed === 0;
			const status: Status = infraError ? "error" : "ok";

			writeSummary(OUT_DIR, server, timestamp, {
				status,
				go_timeout: args.timeoutGo,
				go_tags: server.tags ?? null,
				go_skip: server.skip ?? null,
				serial: args.serial,
				run_regex: args.runRegex ?? null,
				duration_s: result.durationS,
				summary: result.summary,
				failing_tests: result.failing,
				timed_out: result.timedOut,
				exit_code: result.exitCode,
				error: infraError
					? `go test exited ${result.exitCode} with no parsed failures (see ${logFile})`
					: null,
				log_file: logFile,
			});

			const s = result.summary;
			summary.push({
				name: server.name,
				line: infraError
					? `ERROR (exit ${result.exitCode}${result.timedOut ? ", timed out" : ""})`
					: `${s.passed}/${s.total} passed, ${s.failed} failed, ${s.skipped} skipped  (${result.durationS}s)`,
			});
		} catch (e) {
			console.error(`Complement run failed for ${server.name}:`, e);
			writeSummary(OUT_DIR, server, timestamp, {
				status: "error",
				error: String(e),
			});
			summary.push({ name: server.name, line: "ERROR" });
		} finally {
			sweepComplementContainers();
		}

		console.log();
	}

	console.log("=".repeat(60));
	console.log(" Compliance summary");
	console.log("=".repeat(60));
	for (const r of summary) console.log(`  ${r.name.padEnd(22)} ${r.line}`);
}

main();
