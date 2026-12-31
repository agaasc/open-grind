<script lang="ts">
	import CaretDownIcon from "phosphor-svelte/lib/CaretDownIcon";
	import { untrack } from "svelte";

	import MatchBadge from "#lib/components/private-history/MatchBadge.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { inShort, matchFor } from "#lib/meets/match.svelte.ts";
	import type { Match } from "#lib/meets/match.ts";
	import { readProspects } from "#lib/meets/read-chats.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { t } from "#lib/i18n/index.ts";
	import {
		canHost,
		faces,
		presences,
		prospects,
	} from "#lib/meets/people.svelte.ts";
	import { letDowns, toAsk, upcoming } from "#lib/meets/plans.ts";
	import { isRunning, isStay } from "#lib/meets/stays.ts";
	import type { Prospect } from "#lib/meets/people.ts";
	import { stepNames } from "#lib/private-history/describe.ts";
	import { getNow } from "#lib/util/now.ts";
	import DidYouMeet from "./DidYouMeet.svelte";
	import PlanRow from "./PlanRow.svelte";
	import PersonLine from "./PersonLine.svelte";

	const FILTERS = ["online", "host", "near"] as const;
	type Filter = (typeof FILTERS)[number];
	const PAGE = 40;

	let most = $state(PAGE);

	const presence = presences();
	const faceOf = $derived(faces());
	let filters = $state.raw<Filter[]>([]);

	/** All of them at once. */
	const tonight = $derived(filters.length === FILTERS.length);
	function toggle(value: Filter | "tonight") {
		if (value === "tonight") filters = tonight ? [] : [...FILTERS];
		else
			filters = filters.includes(value)
				? filters.filter((one) => one !== value)
				: [...filters, value];
	}

	function passes({ profileId }: Prospect, filter: Filter): boolean {
		switch (filter) {
			case "online":
				return (presence.of(profileId).onlineUntil ?? 0) > getNow();
			case "host":
				return canHost(profileId);
			case "near": {
				const { metres } = presence.of(profileId);
				return (
					metres !== null &&
					metres <= privateHistory.settings.wishKm * 1000
				);
			}
		}
	}
	const asked = $derived(toAsk(privateHistory.plans, getNow()));
	const planned = $derived(
		upcoming(privateHistory.plans, getNow()).filter(
			// They stand above everything else.
			(plan) => !isStay(plan) || !isRunning(plan, getNow()),
		),
	);
	const all = $derived(
		prospects().map((one) => {
			const { metres } = presence.of(one.profileId);
			return {
				...{ one, metres },
				match:
					one.profileId === null
						? null
						: matchFor({ profileId: one.profileId, metres }),
			};
		}),
	);
	const shown = $derived(
		all.filter(({ one }) => filters.every((filter) => passes(one, filter))),
	);
	const known = $derived(
		shown
			.flatMap(({ match, ...of }) =>
				match === null ? [] : [{ ...of, match }],
			)
			.sort((a, b) => b.match.percent - a.match.percent),
	);
	const unknown = $derived(shown.filter(({ match }) => match === null));
	/** Without a percentage they are all there is, so nothing is folded. */
	let opened = $state(false);
	const showsUnknown = $derived(opened || known.length === 0);

	// Their words count too, and are read on this phone.
	$effect(() => {
		if (all.length > 0)
			untrack(() => {
				readProspects().catch((error: unknown) => console.error(error));
			});
	});
</script>

{#snippet line(one: Prospect, fits: string, match: Match | null)}
	{@const letDown =
		one.person === null ? 0 : letDowns(privateHistory.plans, one.person.id)}
	<PersonLine
		person={one.person}
		face={faceOf(one)}
		href={one.profileId === null
			? `/settings/history/${one.key}`
			: `/profile/${one.profileId}`}
		onlineUntil={presence.of(one.profileId).onlineUntil}
		lines={[
			[
				t(stepNames[one.step]),
				...(letDown > 0
					? [t("added.meets.letDown", { count: letDown })]
					: []),
			].join(", "),
			fits,
		]}
	>
		{#snippet end()}
			{#if match !== null}
				<MatchBadge {match} class="text-xl" />
			{/if}
		{/snippet}
	</PersonLine>
{/snippet}

{#each asked as plan (plan.id)}
	<DidYouMeet {plan} />
{/each}
{#if planned.length > 0}
	<section class="flex flex-col gap-2" data-slot="plans">
		<h2 class="px-1 text-sm font-semibold">
			{t("added.meets.plan.list")}
		</h2>
		{#each planned as plan (plan.id)}
			<PlanRow {plan} />
		{/each}
	</section>
{/if}
{#if all.length > 0}
	<section class="flex flex-col gap-2" data-slot="prospects">
		<h2 class="px-1 text-sm font-semibold">
			{t("added.meets.next.prospects")}
		</h2>
		<ChoiceChips
			label={t("added.meets.filter.title")}
			options={(["tonight", ...FILTERS] as const).map((value) => ({
				value,
				name: t(`added.meets.filter.${value}`),
			}))}
			selected={tonight ? ["tonight", ...filters] : filters}
			onToggle={toggle}
		/>
		{#each known as { one, metres, match } (one.key)}
			{@render line(one, inShort(match, metres), match)}
		{/each}
	</section>
	{#if unknown.length > 0}
		<section class="flex flex-col gap-2" data-slot="prospects-unknown">
			{#if known.length > 0}
				<button
					type="button"
					class="flex min-h-13 items-center gap-2 rounded-2xl bg-card px-4 text-start font-semibold"
					aria-expanded={showsUnknown}
					onclick={() => (opened = !opened)}
				>
					<span class="flex-1">
						{t("added.meets.next.unknown", {
							number: formatInteger(unknown.length),
						})}
					</span>
					<CaretDownIcon
						weight="bold"
						class={["size-4", showsUnknown && "rotate-180"]}
					/>
				</button>
			{/if}
			{#if showsUnknown}
				{#each unknown.slice(0, most) as { one } (one.key)}
					{@render line(one, "", null)}
				{/each}
				{#if unknown.length > most}
					<Button variant="ghost" onclick={() => (most += PAGE)}>
						{t("added.oldChats.more")}
					</Button>
				{/if}
			{/if}
		</section>
	{/if}
{/if}
{#if shown.length + planned.length + asked.length === 0}
	<p class="py-8 text-center text-muted-foreground" role="status">
		{t("added.meets.next.none")}
	</p>
{/if}
