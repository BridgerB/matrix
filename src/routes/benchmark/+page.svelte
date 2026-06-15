<script lang="ts">
	import { onMount } from "svelte";
	import data from "$lib/assets/benchmark.json";
	import compareData from "$lib/assets/compare-runs.json";
	import CompareLatency from "$lib/CompareLatency.svelte";

	type Phase = {
		num_messages: number;
		concurrency?: number;
		messages_per_second: number;
		latency_p50_ms: number;
		latency_p95_ms: number;
		latency_p99_ms: number;
		latency_min_ms: number;
		latency_max_ms: number;
		latency_mean_ms: number;
		lat: number[];
	};

	// --- local head-to-head: same 10k run, several servers, shared scale ---
	const compare = compareData as unknown as {
		snapshot: string;
		num_messages: number;
		concurrency: number;
		note: string;
		servers: {
			name: string;
			lang: string;
			color: string;
			sequential: Phase;
			concurrent: Phase;
		}[];
	};
	const hasCompare = compare.servers.length > 0;

	const lc = data.langColors as Record<string, string>;
	const sorted = [...data.servers].sort((a, b) => b.conc - a.conc);
	const maxConc = Math.max(...sorted.map((d) => d.conc));

	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});

	// --- scaling line chart geometry (hand-rolled SVG, no chart dep) ---
	const SC = data.scaling;
	const W = 720;
	const H = 320;
	const PAD = { t: 16, r: 18, b: 40, l: 52 };
	const iw = W - PAD.l - PAD.r;
	const ih = H - PAD.t - PAD.b;
	const maxY = 1100;
	const n = SC.counts.length;
	const xAt = (i: number) => PAD.l + (n === 1 ? 0 : (i / (n - 1)) * iw);
	const yAt = (v: number) => PAD.t + ih - (v / maxY) * ih;
	const yTicks = [0, 250, 500, 750, 1000];

	function linePath(d: (number | null)[]) {
		let p = "";
		let pen = false;
		d.forEach((v, i) => {
			if (v == null) {
				pen = false;
				return;
			}
			p += `${pen ? "L" : "M"}${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)} `;
			pen = true;
		});
		return p.trim();
	}
	const fmt = (v: number) => v.toLocaleString();
</script>

<svelte:head><title>{data.title}</title></svelte:head>

<div class="cmp">
	<a class="back" href="/">← dashboards</a>
	<h1>{data.title}</h1>
	<p class="sub">{data.subtitle}</p>
	<span class="pill">snapshot {data.snapshot}</span>

	{#if hasCompare}
		<h2>Local head-to-head — per-message latency</h2>
		<p class="lbl">
			Same {fmt(compare.num_messages)}-message run, each server in Docker (2 CPU / 4 GB) on
			localhost — pure server latency, no network. Every message plotted individually on a
			<strong>log latency axis</strong> so the sub-millisecond gaps stay visible. Lower = faster.
			Hover for per-message detail. {compare.note}
		</p>
		{#each compare.servers as s (s.name)}
			<span class="pill cmppill" style="border-color:{s.color}66">
				<span class="dot" style="background:{s.color}"></span>{s.name} · {s.lang}
			</span>
		{/each}
		<CompareLatency servers={compare.servers} phaseKey="sequential" label="Sequential (one at a time)" />
		<CompareLatency
			servers={compare.servers}
			phaseKey="concurrent"
			label="Concurrent ({compare.concurrency} workers)"
		/>
	{/if}

	<h2>Concurrent throughput</h2>
	<p class="lbl">10 workers hammering one room — messages/second (higher is better).</p>
	<div class="lb">
		{#each sorted as d (d.name)}
			<div class="row">
				<div class="nm">
					<span class="dot" style="background:{lc[d.lang]}"></span>
					<span>{d.name}<br /><small>{d.lang} · {d.store}</small></span>
				</div>
				<div class="bar">
					<div
						class="fill"
						style="width:{mounted ? ((d.conc / maxConc) * 100).toFixed(1) : 0}%;background:linear-gradient(90deg,{lc[
							d.lang
						]},{lc[d.lang]}99)"
					></div>
				</div>
				<div class="val">{fmt(d.conc)}<small>msg/s</small></div>
			</div>
		{/each}
	</div>

	<h2>Scaling with room depth</h2>
	<p class="lbl">{SC.label} — the disk-backed Rust server collapses; node stays flat, even fully durable.</p>
	<div class="chart">
		<svg viewBox="0 0 {W} {H}" width="100%" role="img" aria-label="throughput vs room depth">
			{#each yTicks as t (t)}
				<line x1={PAD.l} y1={yAt(t)} x2={W - PAD.r} y2={yAt(t)} class="grid" />
				<text x={PAD.l - 8} y={yAt(t) + 4} class="ytick">{fmt(t)}</text>
			{/each}
			{#each SC.counts as c, i (c)}
				<text x={xAt(i)} y={H - PAD.b + 20} class="xtick">{fmt(c)}</text>
			{/each}
			{#each SC.series as s (s.name)}
				<path d={linePath(s.data)} fill="none" stroke={s.color} stroke-width="2.5" />
				{#each s.data as v, i (i)}
					{#if v != null}
						<circle cx={xAt(i)} cy={yAt(v)} r="4" fill={s.color} />
					{/if}
				{/each}
			{/each}
		</svg>
		<div class="legend">
			{#each SC.series as s (s.name)}
				<span><i style="background:{s.color}"></i>{s.name}</span>
			{/each}
		</div>
	</div>

	<h2>The field</h2>
	<p class="lbl">Sequential / concurrent throughput and median latency per server.</p>
	<div class="grid">
		{#each sorted as d (d.name)}
			<div class="card" style="box-shadow:inset 0 2px 0 {lc[d.lang]}55">
				<h3>{d.name}</h3>
				<div class="badges">
					<span class="badge" style="border-color:{lc[d.lang]}66;color:{lc[d.lang]}">{d.lang}</span>
					<span class="badge">{d.store}</span>
					<span class="badge">{d.dur}</span>
				</div>
				<div class="stat"><span>Concurrent</span><b>{fmt(d.conc)}<em> msg/s</em></b></div>
				<div class="stat"><span>Sequential</span><b>{fmt(d.seq)}<em> msg/s</em></b></div>
				<div class="stat"><span>p50 latency</span><b>{d.p50}<em> ms</em></b></div>
			</div>
		{/each}
	</div>

	<p class="foot">{data.note}</p>
</div>

<style>
	.cmp {
		max-width: 1100px;
		margin: 0 auto;
		padding: 34px 20px 80px;
		color: var(--text);
	}
	.back {
		color: var(--muted);
		text-decoration: none;
		font-size: 13px;
	}
	.back:hover {
		color: var(--text);
	}
	h1 {
		font-size: 32px;
		margin: 10px 0 4px;
		letter-spacing: -1px;
		font-weight: 800;
	}
	.sub {
		color: var(--muted);
		margin: 0 0 12px;
		max-width: 720px;
	}
	.pill {
		display: inline-block;
		padding: 5px 12px;
		border: 1px solid var(--border);
		border-radius: 999px;
		color: var(--muted);
		font-size: 12px;
		background: var(--surface-3);
	}
	.cmppill {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		margin: 0 8px 10px 0;
		color: var(--text);
	}
	.cmppill .dot {
		width: 9px;
		height: 9px;
		border-radius: 3px;
	}
	h2 {
		font-size: 13px;
		letter-spacing: 2px;
		text-transform: uppercase;
		color: var(--muted);
		margin: 48px 0 4px;
		font-weight: 700;
	}
	.lbl {
		color: var(--muted);
		font-size: 14px;
		margin: 0 0 20px;
	}
	.lb {
		display: flex;
		flex-direction: column;
		gap: 11px;
	}
	.row {
		display: grid;
		grid-template-columns: 200px 1fr 92px;
		align-items: center;
		gap: 16px;
	}
	.nm {
		display: flex;
		align-items: center;
		gap: 9px;
		font-weight: 600;
		font-size: 14px;
	}
	.nm small {
		color: var(--muted);
		font-weight: 500;
		font-size: 12px;
	}
	.dot {
		width: 9px;
		height: 9px;
		border-radius: 3px;
		flex: none;
	}
	.bar {
		height: 30px;
		border-radius: 8px;
		background: var(--surface-3);
		border: 1px solid var(--border);
		overflow: hidden;
	}
	.fill {
		height: 100%;
		border-radius: 7px;
		width: 0;
		transition: width 1.2s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.val {
		text-align: right;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}
	.val small {
		display: block;
		color: var(--muted);
		font-weight: 500;
		font-size: 11px;
	}
	.chart {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		padding: 14px 16px 10px;
	}
	.grid {
		stroke: #1c2434;
		stroke-width: 1;
	}
	.ytick {
		fill: var(--muted);
		font-size: 11px;
		text-anchor: end;
	}
	.xtick {
		fill: #aeb6c6;
		font-size: 11px;
		text-anchor: middle;
	}
	.legend {
		display: flex;
		gap: 18px;
		flex-wrap: wrap;
		margin-top: 8px;
		color: var(--text-dim);
		font-size: 12.5px;
	}
	.legend span {
		display: flex;
		align-items: center;
		gap: 7px;
	}
	.legend i {
		width: 12px;
		height: 3px;
		border-radius: 2px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		gap: 14px;
	}
	.card {
		background: linear-gradient(180deg, var(--surface), var(--surface-2));
		border: 1px solid var(--border);
		border-radius: 16px;
		padding: 18px;
		transition: transform 0.18s, border-color 0.18s;
	}
	.card:hover {
		transform: translateY(-3px);
		border-color: #34406088;
	}
	.card h3 {
		margin: 0 0 10px;
		font-size: 18px;
	}
	.badges {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		margin: 0 0 8px;
	}
	.badge {
		font-size: 11px;
		padding: 3px 9px;
		border-radius: 999px;
		border: 1px solid var(--border);
		color: var(--muted);
	}
	.stat {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		padding: 5px 0;
		border-top: 1px solid var(--border);
	}
	.stat b {
		font-size: 18px;
		font-variant-numeric: tabular-nums;
	}
	.stat em {
		font-size: 12px;
		color: var(--muted);
		font-style: normal;
	}
	.stat span {
		color: var(--muted);
		font-size: 12.5px;
	}
	.foot {
		color: var(--muted);
		font-size: 12.5px;
		margin-top: 40px;
		border-top: 1px solid var(--border);
		padding-top: 16px;
	}
</style>
