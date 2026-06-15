<script lang="ts">
	import data from "$lib/assets/compliance.json";

	const ICON: Record<string, string> = { pass: "ok", fail: "bad", skip: "sk", none: "none" };
	const TITLE: Record<string, string> = { pass: "pass", fail: "fail", skip: "skip", none: "not run" };

	let onlyFail = $state(false);
	let open = $state<Record<number, boolean>>({});

	const groups = data.groups.map((g, i) => ({ ...g, i }));
	const visible = $derived(onlyFail ? groups.filter((g) => g.fail) : groups);

	function expandAll() {
		open = Object.fromEntries(groups.filter((g) => g.subs.length).map((g) => [g.i, true]));
	}
	function collapseAll() {
		open = {};
	}
</script>

<svelte:head><title>{data.title}</title></svelte:head>

<div class="cmp">
	<a class="back" href="/">← dashboards</a>
	<h1>Complement — test by test</h1>
	<p class="sub">
		{data.servers.length} of {data.servers.length} servers scored · {data.groups.length} top-level
		groups. Click a group to expand its subtests.
	</p>

	<div class="ctrls">
		<button class="btn" onclick={expandAll}>Expand all</button>
		<button class="btn" onclick={collapseAll}>Collapse all</button>
		<label><input type="checkbox" bind:checked={onlyFail} /> only groups failing somewhere</label>
		<span class="legend">
			<span class="i ok"></span><span>pass</span>
			<span class="i bad"></span><span>fail</span>
			<span class="i sk"></span><span>skip</span>
			<span class="i none"></span><span>not run</span>
		</span>
	</div>

	<table>
		<thead>
			<tr>
				<th>Test</th>
				{#each data.servers as srv}
					<th class="srvh"
						><span class="dot" style="background:{srv.color}"></span>{srv.name}<small>{srv.pct}</small
						></th
					>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each visible as g (g.i)}
				<tr
					class="grp"
					class:fr={g.fail}
					class:open={open[g.i]}
					onclick={() => g.subs.length && (open[g.i] = !open[g.i])}
				>
					<td class="name">
						<span class="tog">{g.subs.length ? "▸" : " "}</span><b>{g.name}</b>{#if g.subs.length}<span
								class="ct">{g.subs.length}</span
							>{/if}
					</td>
					{#each g.status as s}
						<td><span class="i {ICON[s]}" title={TITLE[s]}></span></td>
					{/each}
				</tr>
				{#if open[g.i]}
					{#each g.subs as sub}
						<tr class="sub">
							<td class="name" style="padding-left:{sub.indent}px"
								><span class="twig">└</span>{sub.name}</td
							>
							{#each sub.status as s}
								<td><span class="i {ICON[s]}" title={TITLE[s]}></span></td>
							{/each}
						</tr>
					{/each}
				{/if}
			{/each}
		</tbody>
	</table>
</div>

<style>
	.cmp {
		max-width: 1180px;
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
		font-size: 30px;
		margin: 10px 0 4px;
		letter-spacing: -1px;
		font-weight: 800;
	}
	.sub {
		color: var(--muted);
		margin: 0 0 18px;
	}
	.ctrls {
		display: flex;
		gap: 16px;
		align-items: center;
		margin: 0 0 14px;
		flex-wrap: wrap;
		color: var(--muted);
		font-size: 13px;
	}
	.ctrls label {
		cursor: pointer;
		user-select: none;
	}
	.btn {
		background: var(--surface-2);
		border: 1px solid var(--border);
		color: var(--text);
		border-radius: 8px;
		padding: 6px 12px;
		cursor: pointer;
		font-size: 13px;
	}
	.btn:hover {
		border-color: var(--border-hover);
	}
	.legend {
		display: flex;
		gap: 14px;
		align-items: center;
		margin-left: auto;
	}
	.legend span {
		color: var(--muted);
		font-size: 12px;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		font-variant-numeric: tabular-nums;
	}
	thead th {
		position: sticky;
		top: 0;
		background: #0d1119;
		z-index: 2;
		border-bottom: 1px solid var(--border);
		padding: 10px 8px;
		font-size: 13px;
	}
	th.srvh {
		text-align: center;
		min-width: 84px;
	}
	th.srvh small {
		display: block;
		color: var(--muted);
		font-weight: 500;
		font-size: 11px;
		margin-top: 2px;
	}
	th:first-child {
		text-align: left;
		min-width: 330px;
	}
	.dot {
		display: inline-block;
		width: 9px;
		height: 9px;
		border-radius: 3px;
		margin-right: 6px;
		vertical-align: 1px;
	}
	td {
		padding: 5px 8px;
		border-bottom: 1px solid #161b22;
		text-align: center;
	}
	td.name {
		text-align: left;
		color: #d7dde9;
	}
	tr.grp {
		cursor: pointer;
	}
	tr.grp:hover {
		background: #11151d;
	}
	tr.grp.fr td.name b {
		color: #ffd9de;
	}
	tr.grp b {
		font-weight: 600;
	}
	.ct {
		color: var(--muted);
		font-size: 11px;
		margin-left: 8px;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 999px;
		padding: 1px 7px;
	}
	.tog {
		display: inline-block;
		width: 14px;
		color: var(--muted);
		transition: transform 0.12s;
	}
	tr.grp.open .tog {
		transform: rotate(90deg);
	}
	tr.sub {
		background: #0c1017;
	}
	tr.sub td.name {
		color: #9aa3b4;
		font-size: 13px;
	}
	.twig {
		color: var(--border-hover);
		margin-right: 7px;
	}
	.i {
		display: inline-block;
		width: 17px;
		height: 17px;
		border-radius: 50%;
		position: relative;
		vertical-align: middle;
	}
	.cmp :global(.i.ok) {
		background: rgba(55, 216, 164, 0.14);
		box-shadow: inset 0 0 0 1.5px #37d8a4;
	}
	.cmp :global(.i.ok::after) {
		content: "";
		position: absolute;
		left: 5px;
		top: 3px;
		width: 4px;
		height: 8px;
		border: solid #37d8a4;
		border-width: 0 2px 2px 0;
		transform: rotate(45deg);
	}
	.cmp :global(.i.bad) {
		background: rgba(255, 91, 110, 0.14);
		box-shadow: inset 0 0 0 1.5px #ff5b6e;
	}
	.cmp :global(.i.bad::before),
	.cmp :global(.i.bad::after) {
		content: "";
		position: absolute;
		left: 7.5px;
		top: 3.5px;
		width: 2px;
		height: 10px;
		background: #ff5b6e;
		border-radius: 1px;
	}
	.cmp :global(.i.bad::before) {
		transform: rotate(45deg);
	}
	.cmp :global(.i.bad::after) {
		transform: rotate(-45deg);
	}
	.cmp :global(.i.sk) {
		background: #171c26;
		box-shadow: inset 0 0 0 1.5px #5a6473;
	}
	.cmp :global(.i.sk::after) {
		content: "";
		position: absolute;
		left: 4px;
		top: 7px;
		width: 9px;
		height: 2px;
		background: #5a6473;
		border-radius: 1px;
	}
	.cmp :global(.i.none) {
		background: #0e131c;
		box-shadow: inset 0 0 0 1px #1c2433;
	}
	.legend .i {
		width: 14px;
		height: 14px;
	}
</style>
