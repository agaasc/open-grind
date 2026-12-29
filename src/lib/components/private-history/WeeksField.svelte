<script lang="ts">
	import MinusIcon from "phosphor-svelte/lib/MinusIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import { MOST_WEEKS } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	/** How long someone to meet again may be missing. */
	const weeks = $derived(privateHistory.settings.notMetWeeks);

	const change = (by: number) =>
		void privateHistory
			.updateSettings({ notMetWeeks: weeks + by })
			.catch((error: unknown) => {
				console.error(error);
				toast.error(describePrivateError(error));
			});
</script>

<div class="flex items-center gap-2" data-slot="not-met-weeks">
	<Button
		variant="secondary"
		size="icon-lg"
		aria-label={t("added.meets.weeks.fewer")}
		disabled={weeks <= 1}
		onclick={() => change(-1)}
	>
		<MinusIcon weight="bold" />
	</Button>
	<span class="flex-1 text-center text-lg font-semibold" aria-live="polite">
		{t("added.meets.weeks.value", { count: weeks })}
	</span>
	<Button
		variant="secondary"
		size="icon-lg"
		aria-label={t("added.meets.weeks.more")}
		disabled={weeks >= MOST_WEEKS}
		onclick={() => change(1)}
	>
		<PlusIcon weight="bold" />
	</Button>
</div>
