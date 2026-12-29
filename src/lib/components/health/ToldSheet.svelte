<script lang="ts">
	import { untrack } from "svelte";

	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import PeoplePicker from "#lib/components/private-history/PeoplePicker.svelte";
	import { noon } from "#lib/health/days.ts";
	import { changeHealth } from "#lib/health/health.svelte.ts";
	import { testNames } from "#lib/health/model.ts";
	import { testName } from "#lib/health/names.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import DateRow from "./DateRow.svelte";
	import HealthSheet from "./HealthSheet.svelte";
	import Rows from "./Rows.svelte";

	/** Someone says that he has something. */
	let {
		people: startPeople = [],
		open = $bindable(),
	}: { people?: string[]; open: boolean } = $props();

	const INFECTIONS = testNames.filter((name) => name !== "kidneys");
	let people = $state.raw<string[]>([]);
	let found = $state.raw<string[]>([]);
	let sex = $state<number | null>(null);

	const lastWith = (id: string | undefined): number | null =>
		privateHistory.meetings
			.filter(
				({ what, people }) =>
					id !== undefined &&
					what.includes("sex") &&
					people.includes(id),
			)
			.reduce<
				number | null
			>((last, { at }) => Math.max(last ?? 0, at), null);
	$effect(() => {
		if (!open) return;
		untrack(() => {
			people = startPeople;
			found = [];
			sex = lastWith(people[0]);
		});
	});
</script>

<HealthSheet
	bind:open
	title={t("added.health.told.title")}
	canSave={people.length > 0 && found.length > 0}
	onsave={() =>
		changeHealth(
			people.flatMap((person) =>
				found.map((infection) => ({
					id: crypto.randomUUID(),
					item: {
						...{ kind: "told" as const, person, infection, sex },
						...{ at: Date.now(), done: false },
					},
				})),
			),
		)}
>
	<PeoplePicker
		{people}
		unknownPeople={0}
		onChange={(part) => {
			if (part.people === undefined) return;
			people = part.people;
			sex ??= lastWith(people[0]);
		}}
	/>
	<ChoiceChips
		label={t("added.health.told.infection")}
		options={INFECTIONS.map((value) => ({ value, name: testName(value) }))}
		selected={found as (typeof INFECTIONS)[number][]}
		onToggle={(name) =>
			(found = found.includes(name)
				? found.filter((one) => one !== name)
				: [...found, name])}
	/>
	<Rows>
		<DateRow
			label={t("added.health.told.sex")}
			value={sex}
			optional
			max={Date.now()}
			onChange={(day) => (sex = day === null ? null : noon(day))}
		/>
	</Rows>
</HealthSheet>
