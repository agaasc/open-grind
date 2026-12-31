<script lang="ts">
	import CalendarPlusIcon from "phosphor-svelte/lib/CalendarPlusIcon";
	import HandWavingIcon from "phosphor-svelte/lib/HandWavingIcon";
	import LinkIcon from "phosphor-svelte/lib/LinkIcon";
	import NotePencilIcon from "phosphor-svelte/lib/NotePencilIcon";
	import StarIcon from "phosphor-svelte/lib/StarIcon";
	import { toast } from "svelte-sonner";

	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import PlanEditor from "#lib/components/private-history/PlanEditor.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import {
		noNames,
		relationNames,
		stepNames,
		verdictNames,
	} from "#lib/private-history/describe.ts";
	import {
		noSayers,
		type NoSayer,
		relations,
		steps,
		verdicts,
	} from "#lib/private-history/model.ts";
	import { isNoted } from "#lib/private-history/people.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Noted } from "#lib/private-history/private-history-state.svelte.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import {
		type LongPressHandlers,
		menuPressHandlers,
	} from "#lib/util/long-press.ts";
	import ChooseFromJournal from "./ChooseFromJournal.svelte";
	import NoDialog from "./NoDialog.svelte";
	import { profileOfPerson } from "./status-profile";

	let {
		profile,
		onTap,
		busy,
	}: {
		profile: Profile;
		/** Adds or removes the Grindr favorite. */
		onTap: () => void;
		busy: boolean;
	} = $props();

	const who = $derived(profileOfPerson(profile));
	const person = $derived(privateHistory.person(profile.profileId));

	let button: HTMLButtonElement | null = $state(null);
	let open = $state(false);
	let heldOpen = false;
	let choosing = $state(false);
	/** With anything noted or logged he is linked already. */
	const canChoose = $derived(
		privateHistory.people.some(({ id }) => id !== person?.id) &&
			(person === null ||
				(!isNoted(person) &&
					privateHistory.meetingsWith(person.id).length === 0)),
	);
	let askingWhy = $state(false);
	let why = $state<NoSayer>("him");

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

	async function saving(work: () => Promise<unknown>): Promise<boolean> {
		try {
			await work();
			return true;
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
			return false;
		}
	}
	const note = (details: Noted) =>
		saving(() => privateHistory.note({ profile: who, details }));

	async function sayNo(by: NoSayer) {
		if (person?.no?.by === by) {
			await note({ no: null });
			return;
		}
		if (!(await note({ no: { by } }))) return;
		why = by;
		open = false;
		askingWhy = true;
	}

	let planning = $state(false);
	let planFor = $state<string[]>([]);
	const planMeet = () =>
		saving(async () => {
			planFor = [await privateHistory.addProfile(who)];
			planning = true;
		});

	let logging = $state(false);
	let logFor = $state<string[]>([]);
	/** He gets his place in the journal with the first meet. */
	const logMeeting = () =>
		saving(async () => {
			logFor = [await privateHistory.addProfile(who)];
			logging = true;
		});
	const sayHi = async () => {
		if (await saving(() => privateHistory.sayHi(who)))
			toast.success(t("added.private.relation.hiSaved"));
	};

	type Chip = { key: string; name: string; on: boolean; pick: () => unknown };
	const groups: { title: PlainMessageKey; chips: Chip[] }[] = $derived([
		{
			title: "added.private.step.title",
			chips: steps.map((step) => ({
				key: step,
				name: t(stepNames[step]),
				on: person?.step === step,
				pick: () => note({ step: person?.step === step ? null : step }),
			})),
		},
		{
			title: "added.private.verdict.title",
			chips: verdicts.map((verdict) => ({
				key: verdict,
				name: t(verdictNames[verdict]),
				on: person?.verdict === verdict,
				pick: () =>
					note({
						verdict: person?.verdict === verdict ? null : verdict,
					}),
			})),
		},
		{
			title: "added.private.no.title",
			chips: noSayers.map((by) => ({
				key: by,
				name: t(noNames[by]),
				on: person?.no?.by === by,
				pick: () => sayNo(by),
			})),
		},
		{
			title: "added.private.relation.title",
			chips: relations.map((relation) => ({
				key: relation,
				name: t(relationNames[relation]),
				on: person?.relation === relation,
				pick: () =>
					note({
						relation:
							person?.relation === relation ? null : relation,
					}),
			})),
		},
	]);
</script>

{#snippet chips({ title, chips }: (typeof groups)[number])}
	<DropdownMenu.Group aria-label={t(title)}>
		<DropdownMenu.Label>{t(title)}</DropdownMenu.Label>
		<div class="flex flex-wrap gap-1.5 px-2 pb-2">
			{#each chips as { key, name, on, pick } (key)}
				<DropdownMenu.Item
					closeOnSelect={false}
					class={[
						"min-h-11 rounded-full px-3.5",
						on
							? "bg-primary text-primary-foreground focus:bg-primary focus:text-primary-foreground"
							: "bg-secondary",
					]}
					aria-current={on ? "true" : undefined}
					onclick={() => void pick()}
				>
					{name}
				</DropdownMenu.Item>
			{/each}
		</div>
	</DropdownMenu.Group>
{/snippet}

<Button
	size="icon-lg"
	variant="secondary"
	data-slot="status-button"
	class="size-12"
	bind:ref={button}
	disabled={busy}
	aria-haspopup="menu"
	aria-expanded={open}
	aria-label={profile.isFavorite
		? t("profile.topNav.favorite.a11y.remove")
		: t("profile.topNav.favorite.a11y.add")}
	{...handlers}
	onclick={(event) => {
		const holdsClick = heldOpen && event.detail !== 0;
		heldOpen = false;
		if (!holdsClick) onTap();
	}}
>
	<StarIcon weight={profile.isFavorite ? "fill" : "bold"} class="size-6" />
</Button>

<DropdownMenu.Root bind:open>
	<DropdownMenu.Content
		class="w-86 max-w-[calc(100vw-1rem)]"
		align="end"
		customAnchor={button}
		aria-label={t("added.private.statusMenu.a11y.label")}
	>
		<DropdownMenu.Item class="min-h-12" onclick={onTap}>
			<StarIcon
				weight={profile.isFavorite ? "fill" : "bold"}
				class={[
					"size-6 shrink-0",
					profile.isFavorite && "text-favorite",
				]}
			/>
			{t("added.private.favorite")}
		</DropdownMenu.Item>
		<DropdownMenu.Separator />
		{@render chips(groups[0]!)}
		<DropdownMenu.Item class="min-h-12" onclick={() => void planMeet()}>
			<CalendarPlusIcon weight="bold" class="size-6 shrink-0" />
			{t("added.meets.plan.title")}
		</DropdownMenu.Item>
		<DropdownMenu.Separator />
		{@render chips(groups[1]!)}
		<DropdownMenu.Item class="min-h-12" onclick={() => void logMeeting()}>
			<NotePencilIcon weight="bold" class="size-6 shrink-0" />
			{t("added.private.relation.log")}
		</DropdownMenu.Item>
		<DropdownMenu.Item class="min-h-12" onclick={() => void sayHi()}>
			<HandWavingIcon weight="bold" class="size-6 shrink-0" />
			{t("added.private.relation.hiToday")}
		</DropdownMenu.Item>
		<DropdownMenu.Separator />
		{@render chips(groups[2]!)}
		<DropdownMenu.Separator />
		{@render chips(groups[3]!)}
		{#if canChoose}
			<DropdownMenu.Separator />
			<DropdownMenu.Item
				class="min-h-12"
				onclick={() => (choosing = true)}
			>
				<LinkIcon weight="bold" class="size-6 shrink-0" />
				{t("added.private.fromJournal.action")}
			</DropdownMenu.Item>
		{/if}
	</DropdownMenu.Content>
</DropdownMenu.Root>

<ChooseFromJournal profile={who} bind:open={choosing} />
<MeetingEditor startPeople={logFor} meeting={null} bind:open={logging} />
<NoDialog profile={who} by={why} bind:open={askingWhy} />
<PlanEditor startPeople={planFor} plan={null} bind:open={planning} />
