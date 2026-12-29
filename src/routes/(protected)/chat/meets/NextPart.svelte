<script lang="ts">
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { t } from "#lib/i18n/index.ts";
	import {
		canHost,
		faces,
		presences,
		prospects,
	} from "#lib/meets/people.svelte.ts";
	import type { Prospect } from "#lib/meets/people.ts";
	import { stepNames } from "#lib/private-history/describe.ts";
	import { getNow } from "#lib/util/now.ts";
	import PersonLine from "./PersonLine.svelte";

	const FILTERS = ["online", "host", "near"] as const;
	type Filter = (typeof FILTERS)[number];
	const NEAR_METRES = 5_000;

	const presence = presences();
	const faceOf = $derived(faces());
	let filters = $state.raw<Filter[]>([]);

	function passes({ profileId }: Prospect, filter: Filter): boolean {
		switch (filter) {
			case "online":
				return (presence.of(profileId).onlineUntil ?? 0) > getNow();
			case "host":
				return canHost(profileId);
			case "near": {
				const { metres } = presence.of(profileId);
				return metres !== null && metres <= NEAR_METRES;
			}
		}
	}
	const all = $derived(prospects());
	const shown = $derived(
		all.filter((one) => filters.every((filter) => passes(one, filter))),
	);
</script>

{#if all.length > 0}
	<section class="flex flex-col gap-2" data-slot="prospects">
		<h2 class="px-1 text-sm font-semibold">
			{t("added.meets.next.prospects")}
		</h2>
		<ChoiceChips
			label={t("added.meets.filter.title")}
			options={FILTERS.map((value) => ({
				value,
				name: t(`added.meets.filter.${value}`),
			}))}
			selected={filters}
			onToggle={(value) =>
				(filters = filters.includes(value)
					? filters.filter((one) => one !== value)
					: [...filters, value])}
		/>
		{#each shown as one (one.key)}
			<PersonLine
				person={one.person}
				face={faceOf(one)}
				href={one.profileId === null
					? `/settings/history/${one.key}`
					: `/profile/${one.profileId}`}
				onlineUntil={presence.of(one.profileId).onlineUntil}
				lines={[t(stepNames[one.step])]}
			/>
		{/each}
	</section>
{/if}
{#if shown.length === 0}
	<p class="py-8 text-center text-muted-foreground" role="status">
		{t("added.meets.next.none")}
	</p>
{/if}
