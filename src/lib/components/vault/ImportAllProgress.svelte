<script lang="ts">
	import StackPlusIcon from "phosphor-svelte/lib/StackPlusIcon";

	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { importAll } from "#lib/vault/save-from-chats.svelte.ts";

	const now = $derived.by(() => {
		const { phase } = importAll;
		switch (phase.name) {
			case "counting":
				return {
					title: t("added.vault.importAll.counting"),
					about: t("added.vault.importAll.countingAt", {
						at: formatInteger(phase.at),
						total: formatInteger(phase.total),
					}),
					...{ value: phase.at, max: phase.total },
				};
			case "saving": {
				const { plan } = phase;
				const max = plan.photos + plan.videos;
				const value = Math.min(importAll.done, max);
				return {
					title: t("added.vault.importAll.saving", {
						done: formatInteger(value),
						total: formatInteger(max),
					}),
					about: t("added.vault.importAll.savedSize", {
						size: describeCacheSize(importAll.bytes),
						total: describeCacheSize(
							plan.bytesHere + plan.bytesToLoad,
						),
					}),
					...{ value, max },
				};
			}
			default:
				return null;
		}
	});
</script>

{#if now !== null}
	<div
		data-slot="import-all-progress"
		class="flex flex-col gap-2.5 rounded-2xl border border-primary/40 bg-card px-4 py-3.5"
	>
		<div class="flex items-center gap-3">
			<StackPlusIcon weight="bold" class="size-6 shrink-0 text-primary" />
			<span class="flex min-w-0 flex-1 flex-col" role="status">
				<span class="font-semibold">{now.title}</span>
				<span class="text-sm text-muted-foreground">{now.about}</span>
			</span>
			<Button
				variant="secondary"
				disabled={importAll.stopping}
				onclick={() => importAll.stop()}
			>
				{t("added.vault.importAll.stop")}
			</Button>
		</div>
		<Progress value={now.value} max={now.max} aria-label={now.title} />
	</div>
{/if}
