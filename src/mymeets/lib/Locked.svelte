<script lang="ts">
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import { appLock } from "./lock.svelte";
	import Mark from "./Mark.svelte";

	let busy = $state(false);

	async function unlock({ quiet = false } = {}) {
		if (busy) return;
		busy = true;
		try {
			await appLock.unlock();
		} catch (error) {
			console.error(error);
			if (!quiet) toast.error(describePrivateError(error));
		} finally {
			busy = false;
		}
	}

	/** Face ID right away when he opens the app, and not behind his back. */
	onMount(() => {
		const ask = () => {
			if (document.visibilityState === "visible")
				void unlock({ quiet: true });
		};
		ask();
		document.addEventListener("visibilitychange", ask);
		return () => document.removeEventListener("visibilitychange", ask);
	});
</script>

<main
	data-slot="mymeets-locked"
	class="fixed inset-0 flex flex-col items-center justify-center gap-8 bg-background p-safe px-4"
>
	<Mark class="size-26" />
	<h1 class="text-3xl font-semibold" translate="no">MyMeets</h1>
	<Button
		size="lg"
		class="w-full max-w-80"
		aria-busy={busy}
		onclick={() => unlock()}
	>
		{t("added.meets.locked.unlock")}
	</Button>
</main>
