<script lang="ts">
	import { goto } from "$app/navigation";
	import ArchiveIcon from "phosphor-svelte/lib/ArchiveIcon";
	import CalendarDotsIcon from "phosphor-svelte/lib/CalendarDotsIcon";
	import ListIcon from "phosphor-svelte/lib/ListIcon";
	import UserPlusIcon from "phosphor-svelte/lib/UserPlusIcon";
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import TextField from "#lib/components/fields/TextField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import LinkMark from "#lib/components/private-history/LinkMark.svelte";
	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import Stars from "#lib/components/private-history/Stars.svelte";
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { beside } from "#lib/meets/beside.svelte.ts";
	import { stays } from "#lib/meets/stay.svelte.ts";
	import { meetsTab } from "#lib/meets/meets.svelte.ts";
	import { faces, presences } from "#lib/meets/people.svelte.ts";
	import {
		blockedPeople,
		lastMeets,
		notMetFor,
		numbers,
	} from "#lib/meets/people.ts";
	import { isMyMeets } from "#lib/mymeets/here.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import {
		goneNames,
		relationNames,
		verdictNames,
	} from "#lib/private-history/describe.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { linkedProfiles } from "#lib/private-history/linked-profile.ts";
	import {
		isMeet,
		type Meeting,
		type Person,
		relations,
		verdicts,
	} from "#lib/private-history/model.ts";
	import {
		metFilters,
		type MetFilter,
		metRows,
		type PersonRow,
	} from "#lib/private-history/people.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import { getNow } from "#lib/util/now.ts";
	import MeetingCalendar from "./MeetingCalendar.svelte";
	import OnlineAgain from "./OnlineAgain.svelte";
	import PersonLine from "./PersonLine.svelte";
	import WeeksSheet from "./WeeksSheet.svelte";

	const MAX_NAME = 100;
	const PAGE = 60;

	let filter = $state<MetFilter>("all");
	let query = $state("");
	let archived = $state(false);
	let most = $state(PAGE);

	onMount(() => {
		oldChats.load().catch((error: unknown) => console.error(error));
	});

	const presence = presences();
	const faceOf = $derived(faces());
	const linked = $derived(linkedProfiles());
	const last = $derived(lastMeets(privateHistory.meetings, stays()));
	const blockedIds = $derived(
		new Set(
			blockedPeople({
				people: privateHistory.people,
				blocks: Object.values(privateHistory.settings.blocks).flat(),
				saved: savedProfiles.all,
			}).map(({ profileId }) => profileId),
		),
	);
	const rows = $derived(
		metRows({
			people: privateHistory.people,
			meetings: privateHistory.meetings,
			...{ filter, query, archived },
			nameOf: nameOfPerson,
			hasMet: (person) => privateHistory.hasMet(person),
			// Whoever is never again and blocked is under "No" alone.
			isLeftOut: ({ verdict, profileId }) =>
				verdict === "never" &&
				profileId !== null &&
				blockedIds.has(profileId),
		}),
	);
	const looking = $derived(query.trim() !== "" || filter !== "all");
	const weeks = $derived(privateHistory.settings.notMetWeeks);
	const waiting = $derived(
		looking || archived
			? []
			: notMetFor({
					...{ people: privateHistory.people, last, weeks },
					planned: (person) => privateHistory.isPlanned(person),
					now: getNow(),
				}),
	);
	const counted = $derived(
		numbers({
			people: privateHistory.people,
			meetings: privateHistory.meetings,
			stays: stays(),
			now: getNow(),
		}),
	);
	const inArchive = $derived(
		privateHistory.people.filter((person) => person.archived).length,
	);
	const filterName = (value: MetFilter): string => {
		switch (value) {
			case "all":
			case "date":
			case "hi":
				return t(`added.meets.met.filters.${value}`);
			case "sex":
				return t("added.private.type.sex");
			case "noProfile":
				return t("added.private.who.filter");
			default:
				return (verdicts as readonly string[]).includes(value)
					? t(verdictNames[value as (typeof verdicts)[number]])
					: t(relationNames[value as (typeof relations)[number]]);
		}
	};

	const day = (at: number) =>
		formatDate({ date: at, preset: "monthDayYear" });
	const metLine = (person: Person): string => {
		const met = last.get(person.id);
		if (met === undefined) return t("added.private.history.none");
		return [
			t("added.meets.met.last", { date: day(met.at) }),
			t("added.meets.met.times", { count: met.count }),
			...(met.sex === null
				? []
				: [t("added.meets.stay.sexCount", { count: met.sex })]),
		].join(", ");
	};
	/** What he is to him now, in a few words. */
	const about = ({ person, meetings, latest }: PersonRow): string => {
		const said = [
			person.verdict && t(verdictNames[person.verdict]),
			person.relation && t(relationNames[person.relation]),
		].filter((one) => one !== null);
		if (said.length > 0) return said.join(", ");
		if (meetings > 0 && latest !== null && !isMeet(latest))
			return t("added.private.type.hi");
		return t("added.meets.met.noVerdict");
	};

	let rating = $state(false);
	let rated = $state.raw<Meeting | null>(null);
	let rateFor = $state<string[]>([]);
	function rate({ person }: PersonRow) {
		rated = privateHistory.meetingsWith(person.id).find(isMeet) ?? null;
		rateFor = [person.id];
		rating = true;
	}

	let choosingWeeks = $state(false);
	let adding = $state(false);
	let newName = $state("");
	let saving = $state(false);
	async function add() {
		if (saving || newName.trim() === "") return;
		saving = true;
		try {
			const id = await privateHistory.addPerson(newName.trim());
			adding = false;
			newName = "";
			if (beside.room) beside.chosen = id;
			else await goto(`/settings/history/${id}`);
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			saving = false;
		}
	}
</script>

{#if !isMyMeets || meetsTab.searching}
	<div class="flex gap-2">
		<Input
			autofocus={isMyMeets}
			bind:value={query}
			type="search"
			class="min-w-0 flex-1"
			aria-label={t("added.private.people.search")}
			placeholder={t("added.private.people.search")}
			autocomplete="off"
		/>
		{#if isMyMeets}
			<Button
				variant="secondary"
				size="icon-lg"
				aria-label={t("shell.toaster.a11y.close")}
				onclick={() => {
					query = "";
					meetsTab.searching = false;
				}}
			>
				<XIcon weight="bold" class="size-5" />
			</Button>
		{:else}
			<Button
				variant="secondary"
				size="icon-lg"
				aria-label={meetsTab.calendar
					? t("added.meets.met.list")
					: t("added.private.calendar.open")}
				onclick={() => (meetsTab.calendar = !meetsTab.calendar)}
			>
				{#if meetsTab.calendar}
					<ListIcon weight="bold" class="size-5" />
				{:else}
					<CalendarDotsIcon weight="bold" class="size-5" />
				{/if}
			</Button>
		{/if}
	</div>
{/if}
{#if meetsTab.calendar && query.trim() === ""}
	<MeetingCalendar />
{:else}
	{#if !looking && !archived}
		<dl class="grid grid-cols-3 gap-2" data-slot="meets-numbers">
			{#each [[counted.month, t( "added.meets.met.month", { month: formatDate( { date: getNow(), preset: "month" }, ) }, )], [counted.people, t("added.meets.met.people")], [counted.regulars, t("added.meets.met.regulars")]] as const as [value, name] (name)}
				<div
					class="flex flex-col-reverse justify-end gap-0.5 rounded-2xl bg-card p-3"
				>
					<dt class="text-xs text-muted-foreground">{name}</dt>
					<dd class="text-xl font-semibold">
						{formatInteger(value)}
					</dd>
				</div>
			{/each}
		</dl>
	{/if}
	{#if !looking && !archived}
		<OnlineAgain {last} />
	{/if}
	<div class="-mx-4 overflow-x-auto px-4" data-scroll-intent="x">
		<div class="w-max">
			<ChoiceChips
				label={t("added.meets.filter.title")}
				options={metFilters.map((value) => ({
					value,
					name: filterName(value),
				}))}
				selected={[filter]}
				onToggle={(value) => {
					filter = value;
					most = PAGE;
				}}
			/>
		</div>
	</div>
	{#if waiting.length > 0}
		<section class="flex flex-col gap-1" data-slot="not-met">
			<div class="flex min-h-10 items-center gap-2 px-1">
				<h2 class="flex-1 text-sm font-semibold">
					{t("added.meets.met.notFor", { count: weeks })}
				</h2>
				<Button variant="ghost" onclick={() => (choosingWeeks = true)}>
					{t("added.meets.met.change")}
				</Button>
			</div>
			{#each waiting as person (person.id)}
				<PersonLine
					{person}
					face={faceOf({ person, profileId: person.profileId })}
					href={`/settings/history/${person.id}`}
					onlineUntil={presence.of(person.profileId).onlineUntil}
					lines={[
						person.verdict === null
							? ""
							: t(verdictNames[person.verdict]),
						metLine(person),
					]}
				/>
			{/each}
		</section>
	{/if}
	{#if rows.length === 0}
		<p class="py-8 text-center text-muted-foreground" role="status">
			{looking || archived
				? t("added.private.people.notFound")
				: t("added.meets.next.none")}
		</p>
	{:else}
		<section
			class="grid grid-cols-1 gap-x-6 gap-y-1 @2xl:grid-cols-2"
			data-slot="private-people"
		>
			<h2 class="col-span-full px-1 text-sm font-semibold">
				{t("added.meets.met.everyone")}
			</h2>
			{#each rows.slice(0, most) as row (row.person.id)}
				{@const { person, stars, latest } = row}
				{@const mark = privateHistory.markOfPerson(person)}
				{@const profile =
					person.profileId === null ? null : linked(person.profileId)}
				{@const missing =
					person.verdict === null &&
					person.relation === null &&
					privateHistory.hasMet(person)}
				<PersonLine
					{person}
					face={faceOf({ person, profileId: person.profileId })}
					href={`/settings/history/${person.id}`}
					onlineUntil={presence.of(person.profileId).onlineUntil}
					lines={[
						about(row),
						latest !== null && !isMeet(latest)
							? [day(latest.at), latest.place]
									.filter((part) => part !== "")
									.join(", ")
							: metLine(person),
						profile === null
							? t("added.private.people.notLinked")
							: profile.gone !== null
								? t(goneNames[profile.gone])
								: "",
					]}
				>
					{#snippet corner()}
						{#if profile !== null}
							<LinkMark gone={profile.gone !== null} />
						{/if}
					{/snippet}
					{#snippet badge()}
						{#if mark !== null}
							<StatusIcon status={mark} />
						{/if}
						{#if stars !== null}
							<Stars {stars} class="size-3.5" />
						{/if}
					{/snippet}
					{#snippet end()}
						{#if missing}
							<Button
								variant="secondary"
								onclick={() => rate(row)}
							>
								{t("added.meets.met.rate")}
							</Button>
						{/if}
					{/snippet}
				</PersonLine>
			{/each}
			{#if rows.length > most}
				<Button
					variant="ghost"
					class="col-span-full"
					onclick={() => (most += PAGE)}
				>
					{t("added.oldChats.more")}
				</Button>
			{/if}
		</section>
	{/if}
	{#if archived || inArchive > 0}
		<Button
			variant="ghost"
			size="lg"
			onclick={() => (archived = !archived)}
		>
			<ArchiveIcon />
			{archived
				? t("added.private.people.leaveArchive")
				: t("added.private.people.showArchive", {
						total: formatInteger(inArchive),
					})}
		</Button>
	{/if}
	<Button variant="secondary" size="lg" onclick={() => (adding = true)}>
		<UserPlusIcon weight="bold" />
		{t(
			isMyMeets
				? "added.mymeets.dating.addSomeone"
				: "added.private.people.add",
		)}
	</Button>
{/if}

<WeeksSheet bind:open={choosingWeeks} />
<MeetingEditor startPeople={rateFor} meeting={rated} bind:open={rating} />
<ResponsiveDialog.Root bind:open={adding} dismissible={!saving}>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex flex-col gap-4">
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t(
						isMyMeets
							? "added.mymeets.dating.addSomeone"
							: "added.private.people.add",
					)}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body drawerClass="px-4">
				<TextField
					label={t("added.private.people.name")}
					maxLength={MAX_NAME}
					bind:value={newName}
				/>
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer drawerClass="pt-0">
				<Button
					size="lg"
					disabled={newName.trim() === ""}
					aria-busy={saving}
					onclick={add}
				>
					{t("common.actions.save")}
				</Button>
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
