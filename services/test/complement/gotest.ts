import { spawn } from "node:child_process";

// One line of `go test -json` output. https://pkg.go.dev/cmd/test2json
export interface GoTestEvent {
	Action: string; // "run" | "pass" | "fail" | "skip" | "output" | ...
	Package?: string;
	Test?: string;
	Elapsed?: number; // seconds, on pass/fail/skip
	Output?: string;
}

export interface ComplementSummary {
	total: number;
	passed: number;
	failed: number;
	skipped: number;
}

export interface ComplementResult {
	summary: ComplementSummary;
	failing: string[];
	durationS: number;
	exitCode: number | null;
	timedOut: boolean;
	raw: string; // full combined stdout+stderr, for the .log file
}

/**
 * Run Complement against one already-built base image and parse the results.
 * Streams `go test -json`, aggregates TOP-LEVEL tests (Test set, no "/"),
 * tees everything to `raw`, and enforces a wall-clock kill.
 */
export function runComplement(opts: {
	complementDir: string;
	image: string;
	timeoutGo: string; // go test -timeout value, e.g. "60m"
	runRegex?: string;
	tags?: string; // go build tags, e.g. "conduwuit_blacklist" (conduwuit family)
	skip?: string; // -skip regex of tests a server's own CI skips
	serial?: boolean; // -p=1 -parallel=1: run tests one at a time (no container storm)
	wallTimeoutMs: number;
	debug?: boolean;
	onOutput?: (text: string) => void; // live server/test output passthrough
}): Promise<ComplementResult> {
	const {
		complementDir,
		image,
		timeoutGo,
		runRegex,
		tags,
		skip,
		serial,
		wallTimeoutMs,
		debug,
	} = opts;

	// -count=1 disables Go's test cache. Without it, go test caches a passing
	// result and reuses it for the next server (COMPLEMENT_BASE_IMAGE is not part
	// of the cache key), so server B would silently get server A's result.
	const args = ["test", "-json", "-count=1", "-timeout", timeoutGo];
	// serial: one test package + one test at a time, so only ~3 containers exist
	// at once instead of hundreds — removes the load-induced flakiness.
	if (serial) args.push("-p=1", "-parallel=1");
	if (tags) args.push(`-tags=${tags}`);
	if (skip) args.push(`-skip=${skip}`);
	if (runRegex) args.push("-run", runRegex);
	args.push("./tests/...");

	return new Promise((resolve) => {
		const start = performance.now();
		let timedOut = false;

		const child = spawn("go", args, {
			cwd: complementDir,
			env: {
				...process.env,
				COMPLEMENT_BASE_IMAGE: image,
				COMPLEMENT_ALWAYS_PRINT_SERVER_LOGS: debug ? "1" : "0",
				GOTOOLCHAIN: process.env.GOTOOLCHAIN ?? "auto",
			},
		});

		// key = `${Package}\t${Test}` -> outcome
		const results = new Map<string, string>();
		const rawChunks: string[] = [];
		let buf = "";

		const processLine = (line: string) => {
			if (!line.trim()) return;
			let ev: GoTestEvent;
			try {
				ev = JSON.parse(line);
			} catch {
				return; // tolerate non-JSON build output
			}
			if (ev.Output && opts.onOutput) opts.onOutput(ev.Output);
			if (
				ev.Test &&
				!ev.Test.includes("/") &&
				(ev.Action === "pass" || ev.Action === "fail" || ev.Action === "skip")
			) {
				results.set(`${ev.Package}\t${ev.Test}`, ev.Action);
			}
		};

		child.stdout.on("data", (chunk: Buffer) => {
			const s = chunk.toString();
			rawChunks.push(s);
			buf += s;
			let nl = buf.indexOf("\n");
			while (nl >= 0) {
				processLine(buf.slice(0, nl));
				buf = buf.slice(nl + 1);
				nl = buf.indexOf("\n");
			}
		});
		child.stderr.on("data", (chunk: Buffer) => {
			rawChunks.push(chunk.toString());
		});

		const killer = setTimeout(() => {
			timedOut = true;
			child.kill("SIGKILL");
		}, wallTimeoutMs);

		const finish = (exitCode: number | null) => {
			clearTimeout(killer);
			if (buf.trim()) processLine(buf);
			let passed = 0;
			let failed = 0;
			let skipped = 0;
			const failing: string[] = [];
			for (const [key, action] of results) {
				if (action === "pass") passed++;
				else if (action === "skip") skipped++;
				else {
					failed++;
					failing.push(key.split("\t")[1]);
				}
			}
			resolve({
				summary: { total: passed + failed + skipped, passed, failed, skipped },
				failing: failing.sort(),
				durationS: Math.round((performance.now() - start) / 100) / 10,
				exitCode,
				timedOut,
				raw: rawChunks.join(""),
			});
		};

		child.on("close", finish);
		child.on("error", (e) => {
			rawChunks.push(`spawn error: ${e}\n`);
			finish(null);
		});
	});
}
