<script lang="ts">
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { keepAliveLog } from "#lib/push/keep-alive-log.svelte.ts";

	let summary = $state(keepAliveLog.summary());

	onMount(() => {
		const timer = setInterval(() => {
			summary = keepAliveLog.summary();
		}, 3000);
		return () => clearInterval(timer);
	});

	async function copy(): Promise<void> {
		try {
			const clipboard =
				await import("@tauri-apps/plugin-clipboard-manager");
			await clipboard.writeText(keepAliveLog.text());
			toast.success("Log copied to clipboard");
		} catch {
			toast.error("Could not copy the log");
		}
	}
</script>

<section class="flex flex-col gap-2 p-4 text-sm">
	<h2 class="font-medium">Keep-alive log</h2>
	<p class="text-muted-foreground">
		Anonymous. Only times, event types and counts are kept, never account
		ids, names, messages or positions.
	</p>
	<ul class="text-muted-foreground">
		{#each summary as line (line)}
			<li>{line}</li>
		{/each}
	</ul>
	<div class="flex gap-2">
		<Button onclick={copy}>Copy log</Button>
		<Button variant="outline" onclick={() => {
				keepAliveLog.clear();
				summary = keepAliveLog.summary();
			}}
		>
			Clear
		</Button>
	</div>
</section>
