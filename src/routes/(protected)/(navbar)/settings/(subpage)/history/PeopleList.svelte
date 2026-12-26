<script lang="ts">
	import { goto } from "$app/navigation";
	import { resolve } from "$app/paths";
	import ArchiveIcon from "phosphor-svelte/lib/ArchiveIcon";
	import CalendarDotsIcon from "phosphor-svelte/lib/CalendarDotsIcon";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import StarIcon from "phosphor-svelte/lib/StarIcon";
	import UserPlusIcon from "phosphor-svelte/lib/UserPlusIcon";
	import { toast } from "svelte-sonner";

	import TextField from "#lib/components/fields/TextField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { markNames } from "#lib/private-history/describe.ts";
	import { personStatuses, relations } from "#lib/private-history/model.ts";
	import {
		type PeopleFilter,
		peopleRows,
	} from "#lib/private-history/people.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	const MAX_NAME = 100;

	let filter = $state<PeopleFilter>("all");
	let query = $state("");
	let archived = $state(false);
	let adding = $state(false);
	let newName = $state("");
	let saving = $state(false);

	const rows = $derived(
		peopleRows({
			people: privateHistory.people,
			meetings: privateHistory.meetings,
			...{ filter, query, archived },
		}),
	);
	const inArchive = $derived(
		privateHistory.people.filter((person) => person.archived).length,
	);
	const options: { value: PeopleFilter; name: string }[] = $derived([
		{ value: "all", name: t("added.private.people.all") },
		{ value: "noProfile", name: t("added.private.who.filter") },
		...[...personStatuses, ...relations].map((value) => ({
			value,
			name: t(markNames[value]),
		})),
	]);

	async function add() {
		if (saving || newName.trim() === "") return;
		saving = true;
		try {
			const personId = await privateHistory.addPerson(newName.trim());
			adding = false;
			newName = "";
			await goto(
				resolve(
					"/(protected)/(navbar)/settings/(subpage)/history/[personId]",
					{
						personId,
					},
				),
			);
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			saving = false;
		}
	}
</script>

<div class="flex flex-col gap-4">
	<div class="flex gap-2">
		<Input
			bind:value={query}
			type="search"
			class="min-w-0 flex-1"
			aria-label={t("added.private.people.search")}
			placeholder={t("added.private.people.search")}
			autocomplete="off"
		/>
		<Button
			variant="secondary"
			size="icon-lg"
			href="/settings/history/calendar"
			aria-label={t("added.private.calendar.open")}
		>
			<CalendarDotsIcon weight="bold" class="size-5" />
		</Button>
	</div>
	<ChoiceChips
		label={t("added.private.people.title")}
		{options}
		selected={[filter]}
		onToggle={(value) => (filter = value)}
	/>
	{#if rows.length === 0}
		<div class="flex flex-col gap-1 py-8 text-center">
			{#if query.trim() !== "" || filter !== "all" || archived}
				<p class="font-medium">{t("added.private.people.notFound")}</p>
			{:else}
				<p class="font-medium">{t("added.private.people.none")}</p>
				<p class="text-sm text-muted-foreground">
					{t("added.private.people.noneDescription")}
				</p>
			{/if}
		</div>
	{:else}
		<ul class="flex flex-col" data-slot="private-people">
			{#each rows as { person, meetings, last, stars } (person.id)}
				<li class="border-b last:border-b-0">
					<a
						href={resolve(
							"/(protected)/(navbar)/settings/(subpage)/history/[personId]",
							{ personId: person.id },
						)}
						class="flex items-center gap-3 py-3"
					>
						<PersonPhoto
							name={person.name}
							photo={person.photo}
							own={person}
						/>
						<span class="flex min-w-0 flex-1 flex-col">
							<span class="flex items-center gap-1.5 font-medium">
								<span class="truncate" translate="no">
									{person.name ||
										t("added.private.with.unnamed")}
								</span>
								{#if person.status !== null}
									<StatusIcon status={person.status} />
								{/if}
								{#if person.relation !== null}
									<StatusIcon status={person.relation} />
								{/if}
							</span>
							<span class="text-sm text-muted-foreground">
								{#if last !== null}
									{t("added.private.people.last", {
										date: formatDate({
											date: last,
											preset: "monthDayYear",
										}),
									})}
								{:else}
									{t("added.private.history.none")}
								{/if}
							</span>
							<span class="text-xs text-muted-foreground">
								{[
									meetings > 0
										? t("added.private.people.meetings", {
												count: meetings,
											})
										: "",
									person.profileId === null
										? t("added.private.people.notOnGrindr")
										: "",
								]
									.filter((part) => part !== "")
									.join(", ")}
							</span>
						</span>
						{#if stars !== null}
							<span
								class="flex items-center gap-1 font-semibold text-primary"
							>
								<StarIcon weight="fill" class="size-4" />
								{stars.toLocaleString(undefined, {
									maximumFractionDigits: 1,
									minimumFractionDigits: 1,
								})}
							</span>
						{/if}
						<CaretRightIcon class="size-4 shrink-0" />
					</a>
				</li>
			{/each}
		</ul>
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
		{t("added.private.people.add")}
	</Button>
</div>

<ResponsiveDialog.Root bind:open={adding} dismissible={!saving}>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex flex-col gap-4">
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.private.people.add")}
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
