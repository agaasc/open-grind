<script lang="ts">
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { untrack } from "svelte";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { noon } from "#lib/health/days.ts";
	import {
		healthItems,
		removeHealth,
		saveHealth,
	} from "#lib/health/health.svelte.ts";
	import {
		type Vaccine,
		vaccineNames,
		type WithId,
	} from "#lib/health/model.ts";
	import { vaccineName } from "#lib/health/names.svelte.ts";
	import { allowHealthReminders } from "#lib/health/reminders.svelte.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import AskDelete from "./AskDelete.svelte";
	import DateRow from "./DateRow.svelte";
	import HealthSheet from "./HealthSheet.svelte";
	import OwnChips from "./OwnChips.svelte";
	import Rows from "./Rows.svelte";
	import SwitchRow from "./SwitchRow.svelte";

	let {
		vaccine,
		open = $bindable(),
	}: {
		/** Null to add one. */
		vaccine: WithId<Vaccine> | null;
		open: boolean;
	} = $props();

	const begin = (): Vaccine => {
		if (vaccine === null)
			return {
				...{ kind: "vaccine", vaccine: "", next: null, remind: true },
				doses: [noon(Date.now())],
			};
		const { id: _, ...draft } = vaccine;
		return draft;
	};
	let draft = $state.raw<Vaccine>(untrack(begin));
	/** Chosen again, the one that is there goes on. */
	let id = $state<string | undefined>(undefined);
	let asking = $state(false);
	$effect(() => {
		if (!open) return;
		untrack(() => {
			draft = begin();
			id = vaccine?.id;
			asking = false;
		});
	});
	const change = (part: Partial<Vaccine>) => (draft = { ...draft, ...part });

	function choose(name: string) {
		const known = healthItems("vaccine").find(
			(one) => one.vaccine === name,
		);
		if (vaccine === null && known !== undefined) {
			const { id: its, ...item } = known;
			id = its;
			draft = item;
			return;
		}
		if (vaccine === null) id = undefined;
		change({ vaccine: name });
	}
</script>

<HealthSheet
	bind:open
	title={t("added.health.vaccine.title")}
	canSave={draft.vaccine !== "" &&
		(draft.doses.length > 0 || draft.next !== null)}
	onsave={async () => {
		await saveHealth(
			{ ...draft, doses: [...draft.doses].sort((a, b) => a - b) },
			id,
		);
		if (draft.next !== null && draft.remind) void allowHealthReminders();
	}}
	removeLabel={t("added.health.vaccine.delete")}
	onremove={vaccine === null ? undefined : () => (asking = true)}
>
	<OwnChips
		label={t("added.health.vaccine.title")}
		kind="ownVaccine"
		options={vaccineNames.map((value) => ({
			value,
			name: vaccineName(value),
		}))}
		selected={draft.vaccine === "" ? [] : [draft.vaccine]}
		onToggle={choose}
	/>
	<section class="flex flex-col gap-2.5">
		<h3 class="px-1 text-sm font-semibold">
			{t("added.health.vaccine.doses")}
		</h3>
		<Rows>
			{#each draft.doses as dose, index (index)}
				<div class="flex items-center gap-1">
					<div class="flex-1">
						<DateRow
							label={t("added.health.vaccine.dose", {
								number: formatInteger(index + 1),
							})}
							value={dose}
							max={Date.now()}
							onChange={(day) => {
								if (day !== null)
									change({
										doses: draft.doses.with(index, day),
									});
							}}
						/>
					</div>
					<Button
						variant="ghost"
						size="icon"
						aria-label={t("added.health.remove")}
						onclick={() =>
							change({ doses: draft.doses.toSpliced(index, 1) })}
					>
						<XIcon weight="bold" />
					</Button>
				</div>
			{/each}
			<Button
				variant="ghost"
				class="my-1.5 bg-background"
				onclick={() =>
					change({ doses: [...draft.doses, noon(Date.now())] })}
			>
				{t("added.health.vaccine.addDose")}
			</Button>
		</Rows>
	</section>
	<section class="flex flex-col gap-2.5">
		<h3 class="px-1 text-sm font-semibold">
			{t("added.health.vaccine.next")}
		</h3>
		<Rows>
			<DateRow
				label={t("added.health.vaccine.day")}
				value={draft.next}
				optional
				onChange={(next) => change({ next })}
			/>
			{#if draft.next !== null}
				<SwitchRow
					label={t("added.health.vaccine.remind")}
					checked={draft.remind}
					onChange={(remind) => change({ remind })}
				/>
			{/if}
		</Rows>
	</section>
</HealthSheet>
<AskDelete
	bind:open={asking}
	title={t("added.health.vaccine.deleteTitle")}
	onyes={async () => {
		if (vaccine !== null) await removeHealth(vaccine.id);
		open = false;
	}}
/>
