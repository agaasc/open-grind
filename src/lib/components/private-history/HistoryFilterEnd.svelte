<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		shown,
		checked,
		onmore,
		onclear,
	}: {
		shown: number;
		checked: number;
		/** Null once there is nobody left to check. */
		onmore: (() => void) | null;
		onclear: () => void;
	} = $props();
</script>

<div
	class="flex flex-col items-center gap-3 px-4 py-6 text-center"
	data-slot="history-filter-end"
>
	<p class="text-sm text-muted-foreground" role="status">
		{t("added.private.filter.shown", {
			shown: formatInteger(shown),
			checked: formatInteger(checked),
		})}
	</p>
	<div class="flex flex-wrap justify-center gap-2">
		{#if onmore}
			<Button onclick={onmore}>
				{t("added.private.filter.more")}
			</Button>
		{/if}
		<Button variant="outline" onclick={onclear}>
			{t("added.private.filter.clear")}
		</Button>
	</div>
</div>
