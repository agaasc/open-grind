<script lang="ts">
	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import PlanSummary from "#lib/components/private-history/PlanSummary.svelte";
	import { formatList } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { planNames, planWhen } from "#lib/meets/plan-text.svelte.ts";
	import type { Plan } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let { plan }: { plan: Plan } = $props();

	const first = $derived(privateHistory.personById(plan.people[0] ?? ""));
	let open = $state(false);
</script>

<button
	type="button"
	data-slot="plan"
	class="flex w-full items-center gap-3 rounded-3xl bg-card p-3.5 text-start"
	onclick={() => (open = true)}
>
	<PersonPhoto
		name={first?.name ?? ""}
		photo={first?.photo ?? null}
		own={first}
		class="size-13"
	/>
	<span class="flex min-w-0 flex-1 flex-col gap-0.5">
		<span class="flex items-baseline gap-2">
			<span class="min-w-0 flex-1 truncate font-semibold">
				{planNames(plan) || t("added.private.with.unnamed")}
			</span>
			<span class="shrink-0 text-sm font-semibold text-primary">
				{planWhen(plan)}
			</span>
		</span>
		{#if plan.place !== ""}
			<span class="truncate text-sm">{plan.place}</span>
		{/if}
		{#if plan.agreed.length > 0}
			<span class="truncate text-sm text-muted-foreground">
				{formatList(plan.agreed)}
			</span>
		{/if}
	</span>
</button>
<PlanSummary {plan} bind:open />
