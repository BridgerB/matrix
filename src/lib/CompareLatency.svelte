<script lang="ts">
	type Phase = {
		num_messages: number;
		messages_per_second: number;
		latency_p50_ms: number;
		latency_p95_ms: number;
		latency_p99_ms: number;
		latency_min_ms: number;
		latency_max_ms: number;
		lat: number[];
	};
	type Server = {
		name: string;
		lang: string;
		color: string;
		sequential: Phase;
		concurrent: Phase;
	};

	let {
		servers,
		phaseKey,
		label,
	}: { servers: Server[]; phaseKey: "sequential" | "concurrent"; label: string } = $props();

	const CW = 900;
	const CH = 280;
	const CP = { t: 14, r: 16, b: 30, l: 56 };
	const ciw = CW - CP.l - CP.r;
	const cih = CH - CP.t - CP.b;
	const MAX_PTS = 2500; // decimate the drawn polyline; hover still uses full data
	const fmt = (v: number) => v.toLocaleString();

	const view = $derived.by(() => {
		const phases = servers.map((s) => s[phaseKey]);
		// Log y-axis so the fast servers (sub-millisecond → few ms) spread out
		// instead of being crushed against the floor by the slow one. Domain is
		// padded to whole decades around the data.
		const lo = Math.max(0.1, Math.min(...phases.map((p) => p.latency_min_ms)));
		const hi = Math.max(...phases.map((p) => p.latency_max_ms));
		const dlo = Math.floor(Math.log10(lo));
		const dhi = Math.max(dlo + 1, Math.ceil(Math.log10(hi)));
		const y = (v: number) =>
			CP.t + (1 - (Math.log10(Math.max(v, 10 ** dlo)) - dlo) / (dhi - dlo)) * cih;

		const fmtTick = (v: number) => {
			const r = Math.round(v * 100) / 100;
			return r >= 1 ? String(Math.round(r)) : String(r);
		};
		const fmtVal = (v: number) => (v >= 10 ? String(Math.round(v)) : v.toFixed(1));
		const yTicks: number[] = [];
		for (let e = dlo; e <= dhi; e++) {
			yTicks.push(10 ** e);
			if (e < dhi) yTicks.push(3 * 10 ** e);
		}

		const lines = servers.map((s) => {
			const lats = s[phaseKey].lat;
			const n = lats.length;
			const xAt = (i: number) => CP.l + (n <= 1 ? 0 : (i / (n - 1)) * ciw);
			const step = Math.max(1, Math.floor(n / MAX_PTS));
			let d = "";
			let first = true;
			for (let k = 0; k < n; k += step) {
				d += `${first ? "M" : "L"}${xAt(k).toFixed(1)} ${y(lats[k]).toFixed(1)} `;
				first = false;
			}
			if (n > 1) d += `L${xAt(n - 1).toFixed(1)} ${y(lats[n - 1]).toFixed(1)}`;
			return {
				name: s.name,
				color: s.color,
				d: d.trim(),
				lats,
				p50: s[phaseKey].latency_p50_ms,
				p99: s[phaseKey].latency_p99_ms,
				max: s[phaseKey].latency_max_ms,
				mps: s[phaseKey].messages_per_second,
			};
		});

		const n0 = servers[0]?.[phaseKey].lat.length ?? 0;
		const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
			x: CP.l + f * ciw,
			label: Math.round(f * (n0 - 1)).toLocaleString(),
		}));
		return { y, fmtTick, fmtVal, yTicks, lines, xTicks, n: n0 };
	});

	// --- hover cursor / tooltip ---
	let plotEl: HTMLDivElement | undefined;
	let hover = $state<{ idx: number; cx: number; mx: number; my: number; pw: number } | null>(null);
	const TIP_W = 168;

	function onMove(e: PointerEvent) {
		if (!plotEl) return;
		const rect = plotEl.getBoundingClientRect();
		if (!rect.width) return;
		let frac = ((e.clientX - rect.left) / rect.width) * CW;
		frac = (frac - CP.l) / ciw;
		frac = Math.max(0, Math.min(1, frac));
		const idx = Math.round(frac * Math.max(0, view.n - 1));
		hover = {
			idx,
			cx: CP.l + frac * ciw,
			mx: e.clientX - rect.left,
			my: e.clientY - rect.top,
			pw: rect.width,
		};
	}
	function onLeave() {
		hover = null;
	}
</script>

<h3 class="phl">{label}</h3>
<div class="chart">
	<div
		class="plot"
		{@attach (node) => {
			plotEl = node as HTMLDivElement;
		}}
		onpointermove={onMove}
		onpointerleave={onLeave}
		role="img"
		aria-label="{label} per-message latency, interactive"
	>
		<svg viewBox="0 0 {CW} {CH}" width="100%">
			{#each view.yTicks as tk (tk)}
				<line x1={CP.l} y1={view.y(tk)} x2={CW - CP.r} y2={view.y(tk)} class="grid" />
				<text x={CP.l - 8} y={view.y(tk) + 4} class="ytick">{view.fmtTick(tk)}</text>
			{/each}
			{#each view.xTicks as xt (xt.x)}
				<text x={xt.x} y={CH - CP.b + 20} class="xtick">{xt.label}</text>
			{/each}
			<text
				x={CP.l - 44}
				y={CP.t + cih / 2}
				class="axis"
				transform="rotate(-90 {CP.l - 44} {CP.t + cih / 2})">latency ms (log)</text
			>
			{#each view.lines as ln (ln.name)}
				<path d={ln.d} fill="none" stroke={ln.color} stroke-width="0.7" opacity="0.8" />
			{/each}
			{#if hover}
				<line x1={hover.cx} y1={CP.t} x2={hover.cx} y2={CP.t + cih} class="cursor" />
				{#each view.lines as ln (ln.name)}
					<circle cx={hover.cx} cy={view.y(ln.lats[hover.idx])} r="3.4" fill={ln.color} stroke="#0a0c10" stroke-width="1" />
				{/each}
			{/if}
		</svg>
		{#if hover}
			<div
				class="tip"
				style="left:{hover.mx + 14 + TIP_W > hover.pw ? hover.mx - TIP_W - 14 : hover.mx + 14}px; top:{Math.max(8, hover.my - 12)}px"
			>
				<div class="tiph">message #{fmt(hover.idx)}</div>
				{#each view.lines as ln (ln.name)}
					<div class="tiprow">
						<i style="background:{ln.color}"></i>
						<span class="tipn">{ln.name}</span>
						<span class="tipv">{view.fmtVal(ln.lats[hover.idx])} ms</span>
					</div>
				{/each}
			</div>
		{/if}
	</div>
	<div class="legend">
		{#each view.lines as ln (ln.name)}
			<span class="li">
				<i style="background:{ln.color}"></i>
				<b>{ln.name}</b>
				<small>{fmt(ln.mps)} msg/s · p50 {ln.p50}ms · p99 {ln.p99}ms · max {ln.max}ms</small>
			</span>
		{/each}
	</div>
</div>

<style>
	.phl {
		font-size: 13px;
		color: var(--text-dim);
		margin: 18px 0 8px;
		font-weight: 600;
	}
	.chart {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		padding: 14px 16px 12px;
	}
	.plot {
		position: relative;
		touch-action: none;
	}
	.plot svg {
		display: block;
	}
	.grid {
		stroke: #1c2434;
		stroke-width: 1;
	}
	.cursor {
		stroke: #6b7689;
		stroke-width: 1;
		stroke-dasharray: 3 3;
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
	.axis {
		fill: var(--muted);
		font-size: 11px;
		text-anchor: middle;
	}
	.tip {
		position: absolute;
		pointer-events: none;
		background: #0d1119;
		border: 1px solid var(--border);
		border-radius: 9px;
		padding: 8px 10px;
		font-size: 12px;
		min-width: 150px;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
		z-index: 5;
	}
	.tiph {
		color: var(--text-dim);
		font-weight: 600;
		margin-bottom: 6px;
		font-variant-numeric: tabular-nums;
	}
	.tiprow {
		display: flex;
		align-items: center;
		gap: 7px;
		padding: 2px 0;
	}
	.tiprow i {
		width: 9px;
		height: 9px;
		border-radius: 2px;
		flex: none;
	}
	.tipn {
		color: var(--muted);
		flex: 1;
	}
	.tipv {
		color: var(--text);
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 18px;
		margin-top: 10px;
	}
	.li {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
	}
	.li i {
		width: 11px;
		height: 11px;
		border-radius: 3px;
		flex: none;
	}
	.li b {
		font-weight: 600;
	}
	.li small {
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
</style>
