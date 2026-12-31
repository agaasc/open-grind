<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import { isInfection } from "#lib/health/contacts.ts";
	import { saveHealth } from "#lib/health/health.svelte.ts";
	import type { Told, WithId } from "#lib/health/model.ts";
	import { testName } from "#lib/health/names.svelte.ts";
	import { finalTest } from "#lib/health/rules.ts";
	import { longDay, names, orNoName } from "#lib/health/who.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import Row from "./Row.svelte";

	let { told }: { told: WithId<Told> } = $props();

	const who = names();
	const final = $derived(
		told.sex !== null && isInfection(told.infection)
			? finalTest({ infection: told.infection, sex: told.sex })
			: null,
	);
	/** They may have it from him by now. */
	const since = $derived(
		who([
			...new Set(
				privateHistory.meetings
					.filter(
						({ what, at }) =>
							what.includes("sex") &&
							told.sex !== null &&
							at > told.sex,
					)
					.flatMap(({ people }) => people)
					.filter((id) => id !== told.person),
			),
		]),
	);
	function done() {
		const { id, ...item } = told;
		act(saveHealth({ ...item, done: true }, id));
	}
</script>

<article
	data-slot="health-told"
	class="flex flex-col rounded-2xl bg-secondary px-4 py-3"
>
	<div class="flex items-center gap-3 pb-1">
		<div class="min-w-0 flex-1">
			<h3 class="font-semibold">
				{t("added.health.told.text", {
					name: orNoName(who([told.person])),
					infection: testName(told.infection),
				})}
			</h3>
			<p class="text-sm text-muted-foreground">
				{t("added.health.told.when", {
					date: longDay(told.at),
					sex: told.sex === null ? "?" : longDay(told.sex),
				})}
			</p>
		</div>
		<Button variant="ghost" class="bg-background" onclick={done}>
			{t("added.health.told.done")}
		</Button>
	</div>
	<Row
		label={t("added.health.told.clinic")}
		value={t("added.health.told.now")}
		tone="bad"
	/>
	{#if final !== null}
		<Row label={t("added.health.told.final")} value={longDay(final)} />
	{/if}
	{#if since !== ""}
		<Row label={t("added.health.told.since")} value={since} />
	{/if}
</article>
