<svelte:head><title>Performance benchmarks</title></svelte:head>

<main>
	<a class="back" href="/">← dashboards</a>
	<h1>Performance</h1>
	<p class="sub">Message throughput &amp; latency benchmarks across the homeservers.</p>

	<div class="note">
		<p>
			This page will read benchmark results from a JSON asset (like <code>/test</code> does),
			produced by the harness in <code>test/</code> / <code>performance/</code>.
		</p>
		<p class="mut">Wiring the perf data asset is the next step.</p>
	</div>
</main>

<style>
	main {
		max-width: 760px;
		margin: 0 auto;
		padding: 34px 20px 80px;
		color: #e8edf5;
	}
	.back {
		color: #8b94a7;
		text-decoration: none;
		font-size: 13px;
	}
	.back:hover {
		color: #e8edf5;
	}
	h1 {
		font-size: 30px;
		margin: 10px 0 4px;
		letter-spacing: -1px;
		font-weight: 800;
	}
	.sub {
		color: #8b94a7;
		margin: 0 0 24px;
	}
	.note {
		background: #12161f;
		border: 1px solid #222a38;
		border-radius: 12px;
		padding: 18px 20px;
	}
	.note p {
		margin: 0 0 8px;
	}
	.note .mut {
		color: #8b94a7;
		margin: 0;
		font-size: 13px;
	}
	code {
		background: #161b26;
		border: 1px solid #222a38;
		border-radius: 6px;
		padding: 1px 6px;
		font-size: 13px;
	}
</style>
