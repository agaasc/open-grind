<script lang="ts">
	import { encode } from "uqr";

	let { text, label }: { text: string; label: string } = $props();

	const code = $derived(encode(text, { ecc: "M", border: 4 }));
	const path = $derived(
		code.data
			.flatMap((row, y) =>
				row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")),
			)
			.join(""),
	);
</script>

<svg
	role="img"
	aria-label={label}
	viewBox="0 0 {code.size} {code.size}"
	shape-rendering="crispEdges"
	class="aspect-square w-full max-w-72 self-center rounded-2xl bg-white"
>
	<path d={path} fill="#000" />
</svg>
