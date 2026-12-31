<script lang="ts">
	import { toast } from "svelte-sonner";

	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import PlanEditor from "#lib/components/private-history/PlanEditor.svelte";
	import StayEnd from "#lib/components/private-history/StayEnd.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { planNames, planWhen } from "#lib/meets/plan-text.svelte.ts";
	import { meetOf } from "#lib/meets/plans.ts";
	import { loggedIn } from "#lib/meets/stay.svelte.ts";
	import { isStay } from "#lib/meets/stays.ts";
	import type { Plan, PlanOutcome } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let { plan }: { plan: Plan } = $props();

	const stay = $derived(isStay(plan) ? plan : null);
	/** Something was logged, so he was there. */
	const wasThere = $derived(stay !== null && loggedIn(stay).length > 0);

	const NOT = ["heCancelled", "noShow", "iCancelled"] as const;
	const first = $derived(privateHistory.personById(plan.people[0] ?? ""));

	let asking = $state(false);
	let logging = $state(false);
	let moving = $state(false);

	async function close(outcome: PlanOutcome) {
		const { kind, v, id, createdAt, updatedAt, ...draft } = plan;
		void [kind, v, createdAt, updatedAt];
		try {
			await privateHistory.savePlan({ id, draft: { ...draft, outcome } });
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		}
	}
</script>

<section
	class="flex flex-col gap-3 rounded-3xl bg-primary/15 p-4"
	data-slot="did-you-meet"
>
	<div class="flex items-center gap-3">
		<PersonPhoto
			name={first?.name ?? ""}
			photo={first?.photo ?? null}
			own={first}
		/>
		<span class="flex min-w-0 flex-1 flex-col">
			<span class="text-lg font-semibold">
				{t(
					wasThere ? "added.meets.stay.how" : "added.meets.ask.title",
					{ name: planNames(plan) },
				)}
			</span>
			<span class="text-sm text-muted-foreground">
				{[planWhen(plan), plan.place]
					.filter((one) => one !== "")
					.join(", ")}
			</span>
		</span>
	</div>
	{#if asking}
		<ChoiceChips
			label={t("added.meets.ask.no")}
			options={NOT.map((value) => ({
				value,
				name: t(`added.meets.ask.${value}`),
			}))}
			selected={[]}
			onToggle={(outcome) => void close(outcome)}
		/>
	{:else if wasThere}
		<Button size="lg" onclick={() => (logging = true)}>
			{t("added.meets.stay.rate")}
		</Button>
	{:else}
		<div class="flex gap-2">
			<Button size="lg" class="flex-1" onclick={() => (logging = true)}>
				{t("added.meets.ask.yes")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				class="flex-1"
				onclick={() => (asking = true)}
			>
				{t("added.meets.ask.no")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				class="flex-1"
				onclick={() => (moving = true)}
			>
				{t("added.meets.ask.moved")}
			</Button>
		</div>
	{/if}
</section>
{#if stay !== null}
	<StayEnd {stay} bind:open={logging} />
{:else}
	<MeetingEditor
		meeting={null}
		start={meetOf(plan)}
		onsaved={() => close("met")}
		bind:open={logging}
	/>
{/if}
<PlanEditor {plan} bind:open={moving} />
