<script lang="ts">
	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";

	const progress = $derived(vault.progress);
	const label = $derived(
		progress &&
			t("added.vault.save.running", {
				done: formatInteger(
					Math.min(progress.done + 1, progress.total),
				),
				total: formatInteger(progress.total),
			}),
	);
</script>

{#if progress && label}
	<div class="flex flex-col gap-2" data-slot="vault-progress">
		<div class="flex justify-between gap-3 text-sm" role="status">
			<span class="font-medium">{label}</span>
			<span class="text-muted-foreground">
				{describeCacheSize(progress.bytes)}
			</span>
		</div>
		<Progress
			value={progress.done}
			max={progress.total}
			aria-label={label}
		/>
	</div>
{/if}
