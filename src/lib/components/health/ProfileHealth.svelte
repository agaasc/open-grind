<script lang="ts">
	import WarningIcon from "phosphor-svelte/lib/WarningIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import {
		healthOn,
		medicines,
		testDays,
	} from "#lib/health/health.svelte.ts";
	import { healthMarks, markInformed } from "#lib/health/marks.svelte.ts";
	import { testName } from "#lib/health/names.svelte.ts";
	import { longDay } from "#lib/health/who.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { formatList } from "#lib/i18n/format.ts";
	import ToldCard from "./ToldCard.svelte";
	import ToldSheet from "./ToldSheet.svelte";

	/** On his profile, for someone who is in the meets. */
	let { profileId, personId }: { profileId: number; personId: string } =
		$props();
	const mark = $derived(healthMarks.of(profileId));
	const told = $derived(healthMarks.toldBy(profileId));
	const isUsed = $derived(
		healthOn() && (medicines().length > 0 || testDays().length > 0),
	);
	let telling = $state(false);
</script>

{#if mark !== null}
	{@const { contact, kind } = mark}
	<div
		class={[
			"flex flex-col gap-3 rounded-2xl p-4",
			kind === "inform" ? "bg-red-400/15" : "bg-card",
		]}
	>
		<div class="flex items-center gap-3">
			{#if kind === "inform"}
				<WarningIcon
					weight="fill"
					class="size-6 shrink-0 text-red-300"
					aria-hidden="true"
				/>
			{/if}
			<div class="min-w-0 flex-1">
				<h3 class="font-semibold">
					{t(
						kind === "inform"
							? "added.health.inform.not"
							: "added.health.inform.done",
						{ name: formatList(contact.infections.map(testName)) },
					)}
				</h3>
				<p class="text-sm text-muted-foreground">
					{longDay(contact.at)}{contact.bareback
						? `, ${t("added.health.inform.bareback")}`
						: ""}
				</p>
			</div>
		</div>
		{#if kind === "inform"}
			<Button size="lg" onclick={() => act(markInformed(mark))}>
				{t("added.health.inform.mark")}
			</Button>
		{/if}
	</div>
{/if}
{#if told !== null}
	<ToldCard {told} />
{:else if isUsed}
	<Button
		variant="ghost"
		class="self-start text-muted-foreground"
		onclick={() => (telling = true)}
	>
		{t("added.health.told.add")}
	</Button>
	<ToldSheet people={[personId]} bind:open={telling} />
{/if}
