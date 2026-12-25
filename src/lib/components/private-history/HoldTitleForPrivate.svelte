<script lang="ts">
	import { goto } from "$app/navigation";
	import { page } from "$app/state";

	import { playHaptic } from "#lib/haptics.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	const HOLD_MS = 3000;
	const FROM = "/settings/app";
	const TO = "/settings/app/private";

	let timer: ReturnType<typeof setTimeout> | null = null;

	function stop() {
		if (timer !== null) clearTimeout(timer);
		timer = null;
	}

	/** Nothing on the screen tells that the title can be held. */
	function start(event: PointerEvent) {
		stop();
		if (page.url.pathname !== FROM) return;
		if (!(event.target instanceof Element)) return;
		if (event.target.closest("nav h1") === null) return;
		timer = setTimeout(() => {
			timer = null;
			void open();
		}, HOLD_MS);
	}

	async function open() {
		await privateHistory.check().catch(() => undefined);
		if (["checking", "unavailable"].includes(privateHistory.phase)) return;
		playHaptic("longPress");
		await goto(TO);
	}

	$effect(() => stop);
</script>

<svelte:window
	onpointerdown={start}
	onpointerup={stop}
	onpointercancel={stop}
/>
