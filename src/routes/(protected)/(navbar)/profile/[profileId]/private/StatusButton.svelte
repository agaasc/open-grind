<script lang="ts">
	import CalendarPlusIcon from "phosphor-svelte/lib/CalendarPlusIcon";
	import LinkIcon from "phosphor-svelte/lib/LinkIcon";
	import StarIcon from "phosphor-svelte/lib/StarIcon";
	import { toast } from "svelte-sonner";

	import { addFavoriteUser } from "#lib/api/users/favorites.ts";
	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.ts";
	import { reachingProfile } from "#lib/grid/profile-reach.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import {
		markNames,
		relationNames,
		statusNames,
	} from "#lib/private-history/describe.ts";
	import {
		type PersonStatus,
		personStatuses,
		type Relation,
		relations,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import {
		type LongPressHandlers,
		menuPressHandlers,
	} from "#lib/util/long-press.ts";
	import ChooseFromJournal from "./ChooseFromJournal.svelte";
	import { profileOfPerson } from "./status-profile";
	import StatusReasonDialog from "./StatusReasonDialog.svelte";

	const HINTS = {
		met: "added.private.statusHint.met",
		prospective: "added.private.statusHint.prospective",
		dating: "added.private.statusHint.dating",
		notForMe: "added.private.statusHint.notForMe",
		notIntoMe: "added.private.statusHint.notIntoMe",
	} as const satisfies Record<PersonStatus, PlainMessageKey>;

	let {
		profile,
		onFavorite,
		onTap,
		busy,
	}: {
		profile: Profile;
		onFavorite: (isFavorite: boolean) => void;
		/** Adds or removes the Grindr favorite. */
		onTap: () => void;
		busy: boolean;
	} = $props();

	const person = $derived(profileOfPerson(profile));
	const status = $derived(privateHistory.statusOf(profile.profileId));
	/** Also the relation, as in the grid. */
	const mark = $derived(privateHistory.markOf(profile.profileId));

	let button: HTMLButtonElement | null = $state(null);
	let open = $state(false);
	let heldOpen = false;
	let choosing = $state(false);
	/** With a status, a relation or a meeting he is linked already. */
	const canChoose = $derived.by(() => {
		const known = privateHistory.person(profile.profileId);
		return (
			privateHistory.people.some(({ id }) => id !== known?.id) &&
			(known === null ||
				(known.status === null &&
					known.relation === null &&
					privateHistory.meetingsWith(known.id).length === 0))
		);
	});
	let askingWhy = $state(false);
	let why = $state<PersonStatus>("notIntoMe");

	const press = menuPressHandlers({
		openMenu: () => {
			const opened = !open;
			open = true;
			return opened;
		},
		onHold: () => (heldOpen = true),
	});
	const handlers: LongPressHandlers = {
		...press,
		onpointerdown(event) {
			heldOpen = false;
			press.onpointerdown?.(event);
		},
	};

	async function choose(next: PersonStatus | null) {
		try {
			await privateHistory.setStatus({ profile: person, status: next });
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
			return;
		}
		if (next === "notForMe" || next === "notIntoMe") {
			why = next;
			askingWhy = true;
		}
		await keepFavorite();
	}

	const relation = $derived(
		privateHistory.person(profile.profileId)?.relation ?? null,
	);
	async function chooseRelation(next: Relation | null) {
		try {
			await privateHistory.setRelation({
				profile: person,
				relation: next,
			});
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		}
	}

	let logging = $state(false);
	let logFor = $state<string[]>([]);
	/** He gets his place in the journal with the first meeting. */
	async function logMeeting() {
		try {
			logFor = [await privateHistory.addProfile(person)];
			logging = true;
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		}
	}

	/** Everyone with a status stays findable among the favorites. */
	async function keepFavorite() {
		const { profileId } = profile;
		if (profile.isFavorite) return;
		try {
			await reachingProfile({
				profileId,
				request: () => addFavoriteUser({ profileId }),
			});
			onFavorite(true);
		} catch (error) {
			console.error(error);
			toast(t("added.private.statusMenu.favoriteFailed"));
		}
	}
</script>

<Button
	size="icon-lg"
	variant="secondary"
	data-slot="status-button"
	class="size-12"
	bind:ref={button}
	disabled={busy}
	aria-haspopup="menu"
	aria-expanded={open}
	aria-label={mark === null
		? profile.isFavorite
			? t("profile.topNav.favorite.a11y.remove")
			: t("profile.topNav.favorite.a11y.add")
		: t("added.private.statusMenu.a11y.current", {
				status: t(markNames[mark]),
			})}
	{...handlers}
	onclick={(event) => {
		const holdsClick = heldOpen && event.detail !== 0;
		heldOpen = false;
		if (holdsClick) return;
		// A tap must not undo a status by accident.
		if (mark === null) onTap();
		else open = true;
	}}
>
	{#if mark === null}
		<StarIcon
			weight={profile.isFavorite ? "fill" : "bold"}
			class="size-6"
		/>
	{:else}
		<StatusIcon status={mark} named={false} class="size-6" />
	{/if}
</Button>

<DropdownMenu.Root bind:open>
	<DropdownMenu.Content
		class="w-76 max-w-[calc(100vw-1rem)]"
		align="end"
		customAnchor={button}
		aria-label={t("added.private.statusMenu.a11y.label")}
	>
		<DropdownMenu.Group aria-label={t("added.private.relation.title")}>
			<DropdownMenu.Label>
				{t("added.private.relation.title")}
			</DropdownMenu.Label>
			<div class="grid grid-cols-2 gap-1">
				{#each relations as one (one)}
					<DropdownMenu.Item
						class={["min-h-11", { "bg-muted": one === relation }]}
						aria-current={one === relation ? "true" : undefined}
						onclick={() =>
							chooseRelation(one === relation ? null : one)}
					>
						<StatusIcon
							status={one}
							named={false}
							class="size-5 shrink-0"
						/>
						{t(relationNames[one])}
					</DropdownMenu.Item>
				{/each}
			</div>
		</DropdownMenu.Group>
		<DropdownMenu.Separator />
		{#each personStatuses as option (option)}
			<DropdownMenu.Item
				class={["min-h-14", { "bg-muted": option === status }]}
				aria-current={option === status ? "true" : undefined}
				onclick={() => choose(option)}
			>
				<StatusIcon
					status={option}
					named={false}
					class="size-6 shrink-0"
				/>
				<span class="flex flex-col">
					<span>{t(statusNames[option])}</span>
					<span class="text-xs font-normal opacity-70">
						{t(HINTS[option])}
					</span>
				</span>
			</DropdownMenu.Item>
			{#if option === "met"}
				<DropdownMenu.Item
					class={[
						"min-h-14",
						{
							"bg-muted": status === null && profile.isFavorite,
						},
					]}
					onclick={() => choose(null)}
				>
					<StarIcon
						weight="fill"
						class="size-6 shrink-0 text-favorite"
					/>
					<span class="flex flex-col">
						<span>{t("added.private.status.favorite")}</span>
						<span class="text-xs font-normal opacity-70">
							{t("added.private.statusHint.favorite")}
						</span>
					</span>
				</DropdownMenu.Item>
				{#if canChoose}
					<DropdownMenu.Item
						class="min-h-14"
						onclick={() => (choosing = true)}
					>
						<LinkIcon weight="bold" class="size-6 shrink-0" />
						<span class="flex flex-col">
							<span>{t("added.private.fromJournal.action")}</span>
							<span class="text-xs font-normal opacity-70">
								{t("added.private.fromJournal.hint")}
							</span>
						</span>
					</DropdownMenu.Item>
				{/if}
			{/if}
		{/each}
		<DropdownMenu.Separator />
		<DropdownMenu.Item class="min-h-14" onclick={() => void logMeeting()}>
			<CalendarPlusIcon weight="bold" class="size-6 shrink-0" />
			<span class="flex flex-col">
				<span>{t("added.private.relation.log")}</span>
				<span class="text-xs font-normal opacity-70">
					{t("added.private.relation.logHint")}
				</span>
			</span>
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<ChooseFromJournal
	profile={person}
	bind:open={choosing}
	onlinked={() => void keepFavorite()}
/>
<MeetingEditor startPeople={logFor} meeting={null} bind:open={logging} />
<StatusReasonDialog profile={person} status={why} bind:open={askingWhy} />
