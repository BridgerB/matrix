#!/usr/bin/env python3
"""Build the dashboard comparison asset from the latest benchmark results.

Reads the most recent <server>_*.json for each server below and writes a slim
asset (latency arrays only, no per-message i/t) to the SvelteKit lib so the
/benchmark head-to-head chart can render it. Re-run after any new run.
"""
import json
import glob
import os

ROOT = os.path.dirname(__file__)
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "..", "..", "src", "lib", "assets", "compare-runs.json")

META = {
    "strix-sqlite": {"name": "strix (sqlite)", "lang": "TypeScript", "color": "#3aa0ff"},
    "continuwuity": {"name": "Continuwuity", "lang": "Rust", "color": "#ff8a5b"},
    "synapse": {"name": "Synapse", "lang": "Python", "color": "#ffd14d"},
}
ORDER = ["strix-sqlite", "continuwuity", "synapse"]

STAT_KEYS = [
    "num_messages", "concurrency", "messages_per_second",
    "latency_p50_ms", "latency_p95_ms", "latency_p99_ms",
    "latency_min_ms", "latency_max_ms", "latency_mean_ms",
]


def latest(server):
    fs = sorted(glob.glob(os.path.join(DATA, f"{server}_*.json")))
    if not fs:
        raise SystemExit(f"no result files for {server}")
    return json.load(open(fs[-1]))


def slim(phase):
    out = {k: phase[k] for k in STAT_KEYS if k in phase}
    out["lat"] = [m["lat"] for m in phase["per_message"]]
    return out


servers = []
for key in ORDER:
    d = latest(key)
    m = META[key]
    servers.append({
        "name": m["name"], "lang": m["lang"], "color": m["color"],
        "sequential": slim(d["sequential"]),
        "concurrent": slim(d["concurrent"]),
    })

out = {
    "snapshot": "2026-06-14",
    "num_messages": servers[0]["sequential"]["num_messages"],
    "concurrency": servers[0]["concurrent"].get("concurrency", 10),
    "note": "strix on SQLite, Continuwuity (RocksDB), Synapse (Postgres).",
    "servers": servers,
}
json.dump(out, open(OUT, "w"))
print(f"wrote {OUT}  ({round(os.path.getsize(OUT)/1024)} KB, {out['num_messages']} msgs)")
for s in servers:
    print(f"  {s['name']:<15} seq {s['sequential']['messages_per_second']:>9} msg/s | "
          f"conc {s['concurrent']['messages_per_second']:>9} msg/s")
