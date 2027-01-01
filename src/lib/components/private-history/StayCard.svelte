<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import CoffeeIcon from "phosphor-svelte/lib/CoffeeIcon";
	import DropIcon from "phosphor-svelte/lib/DropIcon";
	import FlameIcon from "phosphor-svelte/lib/FlameIcon";

	import PrepareSheet from "#lib/components/health/bottoming/PrepareSheet.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { assistantOn } from "#lib/health/health.svelte.ts";
	import { formatClockTime, formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { planNames, stayEnds } from "#lib/meets/plan-text.svelte.ts";
	import { beginSession, loggedIn } from "#lib/meets/stay.svelte.ts";
	import {
		dayNumber,
		daysOf,
		type Stay,
		timesSex,
	} from "#lib/meets/stays.ts";
	import { dayKey } from "#lib/private-history/calendar.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { getNow } from "#lib/util/now.ts";
	import MeetingEditor from "./MeetingEditor.svelte";
	import PersonPhoto from "./PersonPhoto.svelte";

	/** He is there now, so what they do is logged from here. */
	let { stay }: { stay: Stay } = $props();

	const first = $derived(privateHistory.personById(stay.people[0] ?? ""));
	const sex = $derived(
		loggedIn(stay).filter(({ what }) => what.includes("sex")),
	);
	const lastTime = $derived.by(() => {
		const at = sex[0]?.at;
		if (at === undefined) return "";
		return dayKey(at) === dayKey(getNow())
			? formatClockTime(at)
			: `${formatDate({ date: at, preset: "weekday" })}, ${formatClockTime(at)}`;
	});

	let preparing = $state(false);
	let logging = $state(false);
	let begun = $state.raw<ReturnType<typeof beginSession> | null>(null);
	function log(kind: "sex" | "date") {
		begun = beginSession(stay, {
			kind,
			at: Math.floor(Date.now() / 60_000) * 60_000,
		});
		logging = true;
	}
</script>

<section
	data-slot="stay-now"
	class="flex flex-col gap-3.5 rounded-3xl bg-primary/15 p-4"
>
	<a href="/settings/stay/{stay.id}" class="flex items-center gap-3">
		<PersonPhoto
			name={nameOfPerson(first)}
			photo={first?.photo ?? null}
			own={first}
			class="size-14"
		/>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="truncate text-lg font-semibold" translate="no">
				{t("added.meets.stay.with", { name: planNames(stay) })}
			</span>
			<span class="text-sm">
				{t("added.meets.stay.day", {
					day: String(dayNumber(stay, getNow())),
					total: String(daysOf(stay).length),
					until: stayEnds(stay),
				})}
			</span>
		</span>
		<CaretRightIcon weight="bold" class="size-4.5 shrink-0" />
	</a>
	<div class="flex gap-2">
		<Button size="lg" class="flex-1" onclick={() => log("sex")}>
			<FlameIcon weight="bold" />
			{t("added.meets.stay.sex")}
		</Button>
		<Button
			size="lg"
			variant="ghost"
			class="flex-1 bg-background"
			onclick={() => log("date")}
		>
			<CoffeeIcon weight="bold" />
			{t("added.meets.stay.date")}
		</Button>
	</div>
	{#if assistantOn()}
		<Button
			variant="ghost"
			class="bg-background"
			onclick={() => (preparing = true)}
		>
			<DropIcon weight="bold" />
			{t("added.health.bottom.later")}
		</Button>
	{/if}
	{#if sex.length > 0}
		<span class="text-sm">
			{t("added.meets.stay.so", { count: timesSex(sex) })},
			{t("added.meets.stay.last", { when: lastTime })}
		</span>
	{/if}
</section>
<MeetingEditor meeting={null} {stay} start={begun} bind:open={logging} />
<PrepareSheet bind:open={preparing} />
