<svelte:head><title>Matrix homeserver dashboards</title></svelte:head>

<main>
	<h1>Matrix homeserver dashboards</h1>
	<p class="sub">Black-box comparisons across six Matrix homeservers.</p>

	<div class="cards">
		<a class="card" href="/test">
			<span class="tag">Complement</span>
			<h2>Compliance →</h2>
			<p>Official spec test suite, test-by-test, per server.</p>
		</a>
		<a class="card" href="/performance">
			<span class="tag">Benchmarks</span>
			<h2>Performance →</h2>
			<p>Message throughput &amp; latency under load.</p>
		</a>
	</div>
</main>

<style>
	:global(body) {
		margin: 0;
		background: #0a0c10;
		color: #e8edf5;
		font: 15px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
		-webkit-font-smoothing: antialiased;
	}
	main {
		max-width: 760px;
		margin: 0 auto;
		padding: 80px 20px;
	}
	h1 {
		font-size: 34px;
		margin: 0 0 6px;
		letter-spacing: -1px;
		font-weight: 800;
	}
	.sub {
		color: #8b94a7;
		margin: 0 0 36px;
	}
	.cards {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 18px;
	}
	.card {
		display: block;
		background: #12161f;
		border: 1px solid #222a38;
		border-radius: 14px;
		padding: 24px;
		text-decoration: none;
		color: inherit;
		transition: border-color 0.12s, transform 0.12s;
	}
	.card:hover {
		border-color: #3a4660;
		transform: translateY(-2px);
	}
	.tag {
		display: inline-block;
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: #8b94a7;
		background: #161b26;
		border: 1px solid #222a38;
		border-radius: 999px;
		padding: 2px 9px;
	}
	.card h2 {
		font-size: 21px;
		margin: 14px 0 6px;
	}
	.card p {
		color: #8b94a7;
		margin: 0;
		font-size: 14px;
	}
	@media (max-width: 560px) {
		.cards {
			grid-template-columns: 1fr;
		}
	}
</style>
