<script lang="ts">
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
</script>

{#if privateHistory.covered}
	<div
		data-slot="private-cover"
		role="dialog"
		aria-modal="true"
		aria-label={t("added.private.cover.title")}
		class="fixed inset-0 z-9999 flex flex-col items-center justify-center gap-6 bg-black"
	>
		<LockKeyIcon class="size-14 text-muted-foreground" />
		<Button size="lg" onclick={() => privateHistory.comeBack()}>
			{t("added.private.cover.open")}
		</Button>
	</div>
{/if}
