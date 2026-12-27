<script lang="ts">
	import { goto } from "$app/navigation";
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import EyeIcon from "phosphor-svelte/lib/EyeIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { getProfile, onProfileEdit } from "#lib/api/users/profiles.ts";
	import { getTags } from "#lib/api/users/tags.ts";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import TextField from "#lib/components/fields/TextField.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { Skeleton } from "#lib/components/ui/skeleton/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { t } from "#lib/i18n/index.ts";
	import {
		type Profile,
		SexualPosition,
		sexualPositionSchema,
		sexualPositions,
	} from "#lib/model/users/profiles.ts";
	import {
		gridFor,
		isWorn,
		type Looks,
		copySrc,
		LONGEST_MOOD_NAME,
		looksOf,
		restOf,
		withUploaded,
		type Mood,
		type MoodGrid,
	} from "#lib/moods/model.ts";
	import { gridNow, showInGrid } from "#lib/moods/grid.ts";
	import { chooseMood, chosenMood } from "#lib/moods/chosen.svelte.ts";
	import { copyPhotos } from "#lib/moods/copies.ts";
	import {
		moodsElsewhere,
		moodsOf,
		saveMood,
	} from "#lib/moods/moods.svelte.ts";
	import {
		wear,
		type WearResult,
		wornWithoutTrouble,
	} from "#lib/moods/wear.ts";
	import { buildTagOptions } from "../profile/options";
	import MoodPreview from "./MoodPreview.svelte";
	import MoodResult from "./MoodResult.svelte";

	const { data }: import("./$types").PageProps = $props();

	const profileId = $derived(data.ourProfileId);
	const moods = $derived(moodsOf(profileId));

	let profile = $state.raw<Profile | null>(null);
	let failed = $state(false);
	let tagLabel = $state.raw<(key: string) => string | undefined>(
		() => undefined,
	);
	let previewing = $state(false);
	let seen = $state.raw<Mood | null>(null);
	let busy = $state(false);
	let result = $state.raw<{ mood: string; outcome: WearResult } | null>(null);

	async function load(id: number) {
		try {
			profile = await getProfile(id);
		} catch (error) {
			console.error(error);
			failed = true;
		}
	}

	$effect(() => {
		void load(profileId);
		return onProfileEdit((edit) => {
			if (edit.profileId === profileId) void load(profileId);
		});
	});

	void getTags()
		.then((tags) => {
			({ resolveLabel: tagLabel } = buildTagOptions({
				tags,
				isOffered: () => true,
			}));
		})
		.catch(console.error);

	const worn = $derived(
		moods.find(
			(looks) =>
				looks.id === chosenMood(profileId) &&
				profile !== null &&
				isWorn({ looks, profile }),
		) ?? null,
	);
	const positionOf = (mood: Mood) => {
		const { data } = sexualPositionSchema.safeParse(mood.sexualPosition);
		return data === undefined ? null : sexualPositions[data];
	};
	const summary = (mood: Mood): string =>
		[
			mood.photos.length === 0
				? t("added.moods.photosAsNow")
				: t("added.moods.photos", { count: mood.photos.length }),
			positionOf(mood),
			mood.rest ? t("added.moods.whole.badge") : null,
		]
			.filter((part) => part !== null)
			.join(", ");

	const elsewhere = $derived(moodsElsewhere(profileId));
	/** Asks what to call it, which is not the name on Grindr. */
	let naming = $state(false);
	let wholeName = $state("");
	/** Asks before a whole profile replaces the one there is. */
	let asking = $state.raw<Mood | null>(null);
	let gridBefore: MoodGrid | null = null;
	let chosenBefore: string | null = null;

	async function use(mood: Mood) {
		const { name, grid, ...looks } = mood;
		asking = null;
		busy = true;
		try {
			const outcome = await wear({ profileId, looks });
			// Kept even when something else failed, or they would be uploaded twice.
			if (Object.keys(outcome.uploaded).length > 0)
				await saveMood({
					profileId,
					mood: withUploaded(mood, outcome.uploaded),
				});
			chosenBefore = chosenMood(profileId);
			if (outcome.texts.ok || outcome.photos.ok)
				chooseMood(profileId, mood.id);
			gridBefore = null;
			if (grid && (outcome.texts.ok || outcome.photos.ok)) {
				gridBefore = gridNow();
				showInGrid(grid);
			}
			if (wornWithoutTrouble(outcome)) {
				result = null;
				toast.success(t("added.moods.done", { name }));
			} else result = { mood: name, outcome };
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.moods.loadFailed"), error });
		} finally {
			busy = false;
		}
	}

	/** The profile as it is, with its pictures, for any account. */
	async function saveWhole(from: Profile, name: string) {
		naming = false;
		busy = true;
		try {
			const looks = looksOf(from);
			const mood: Mood = {
				...looks,
				id: crypto.randomUUID(),
				name: name.trim(),
				rest: restOf(from),
				copies: await copyPhotos(looks.photos),
			};
			await saveMood({ profileId, mood });
			toast.success(t("added.moods.whole.saved"));
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.moods.saveFailed"), error });
		} finally {
			busy = false;
		}
	}

	async function bring(mood: Mood) {
		try {
			await saveMood({ profileId, mood });
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.moods.saveFailed"), error });
		}
	}

	async function goBack(before: Looks) {
		result = null;
		busy = true;
		try {
			if (gridBefore !== null) showInGrid(gridBefore);
			await wear({ profileId, looks: before });
			chooseMood(profileId, chosenBefore);
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.moods.loadFailed"), error });
		} finally {
			busy = false;
		}
	}

	async function start(from: Profile) {
		const looks = looksOf(from);
		const starters: Pick<Mood, "name" | "sexualPosition">[] = [
			{
				name: t("added.moods.starter.bottom"),
				sexualPosition: SexualPosition.Bottom,
			},
			{
				name: t("added.moods.starter.vers"),
				sexualPosition: SexualPosition.Versatile,
			},
			{
				name: t("added.moods.starter.top"),
				sexualPosition: SexualPosition.Top,
			},
		];
		try {
			for (const starter of starters)
				await saveMood({
					profileId,
					mood: {
						...looks,
						...starter,
						id: crypto.randomUUID(),
						grid: gridFor(starter.sexualPosition),
					},
				});
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.moods.saveFailed"), error });
		}
	}
</script>

{#snippet whole(from: Profile)}
	<section class="flex flex-col gap-3 rounded-2xl border p-5">
		<h2 class="font-semibold">{t("added.moods.whole.title")}</h2>
		<p class="text-sm text-muted-foreground">
			{t("added.moods.whole.description")}
		</p>
		<Button
			size="lg"
			variant="secondary"
			disabled={busy}
			onclick={() => {
				wholeName = "";
				naming = true;
			}}
		>
			{t("added.moods.whole.save")}
		</Button>
	</section>
{/snippet}

{#snippet others()}
	{#if elsewhere.length > 0}
		<section class="flex flex-col gap-2" data-slot="moods-elsewhere">
			<h2 class="px-1 text-sm font-medium">
				{t("added.moods.whole.elsewhere")}
			</h2>
			{#each elsewhere as mood (mood.id)}
				{@const [photo] = mood.photos}
				<div class="flex items-center gap-3 rounded-2xl border p-3">
					<UserAvatar
						mediaHash={null}
						saved={photo !== undefined && mood.copies?.[photo]
							? copySrc(mood.copies[photo])
							: null}
						own
						class="size-14 shrink-0 overflow-hidden rounded-xl"
					/>
					<div class="flex min-w-0 flex-1 flex-col">
						<span class="truncate font-medium" translate="no">
							{mood.name}
						</span>
						<span class="text-sm text-muted-foreground">
							{t("added.moods.photos", {
								count: mood.photos.length,
							})}, {t("added.moods.whole.badge")}
						</span>
					</div>
					<Button disabled={busy} onclick={() => void bring(mood)}>
						{t("added.moods.whole.bring")}
					</Button>
				</div>
			{/each}
		</section>
	{/if}
{/snippet}

{#if failed}
	<p class="px-1 py-8 text-center text-destructive">
		{t("added.moods.loadFailed")}
	</p>
{:else if profile === null}
	<Skeleton class="h-120 w-full rounded-2xl" />
{:else if moods.length === 0}
	{@const current = profile}
	<section class="flex flex-col gap-4 rounded-2xl border p-5">
		<h2 class="text-lg font-semibold">{t("added.moods.empty.title")}</h2>
		<p class="text-sm text-muted-foreground">
			{t("added.moods.empty.description")}
		</p>
		<Button size="lg" onclick={() => void start(current)}>
			{t("added.moods.empty.start")}
		</Button>
		<p class="text-sm text-muted-foreground">
			{t("added.moods.empty.startHint")}
		</p>
		<Button size="lg" variant="secondary" href="/settings/moods/new">
			{t("added.moods.new")}
		</Button>
	</section>
	{@render others()}
	{@render whole(current)}
{:else}
	<ul aria-label={t("added.moods.yours")} class="flex flex-col gap-3">
		{#each moods as mood (mood.id)}
			{@const photo = mood.photos[0] ?? profile.medias[0]?.mediaHash}
			{@const on = mood.id === worn?.id}
			<li
				data-slot="mood"
				class={[
					"flex items-center gap-3 rounded-3xl border-2 bg-card p-3",
					{ "border-primary": on, "border-transparent": !on },
				]}
			>
				<UserAvatar
					mediaHash={photo ?? null}
					saved={photo !== undefined && mood.copies?.[photo]
						? copySrc(mood.copies[photo])
						: null}
					own
					class="size-18 shrink-0 overflow-hidden rounded-2xl"
				/>
				<div class="flex min-w-0 flex-1 flex-col gap-0.5">
					<h2 class="truncate text-lg font-semibold" translate="no">
						{mood.name}
					</h2>
					<span class="truncate text-sm">
						<span class="text-muted-foreground">
							{t("added.moods.profileName")}
						</span>
						{#if mood.displayName}
							<span translate="no">{mood.displayName}</span>
						{:else}
							{t("added.moods.noProfileName")}
						{/if}
					</span>
					{#if on}
						<span
							class="flex items-center gap-1 text-sm font-semibold text-primary"
						>
							<CheckIcon weight="bold" class="size-3.5" />
							{t("added.moods.onNow")}
						</span>
					{:else}
						<span class="text-sm text-muted-foreground">
							{summary(mood)}
						</span>
					{/if}
				</div>
				<Button
					variant="secondary"
					class="shrink-0"
					disabled={busy}
					aria-label={t("added.moods.view.of", { name: mood.name })}
					onclick={() => {
						seen = mood;
						previewing = true;
					}}
				>
					<EyeIcon weight="bold" class="size-4.5" />
					{t("added.moods.view.open")}
				</Button>
			</li>
		{/each}
	</ul>
	{#if busy}
		<p role="status" class="flex items-center justify-center gap-2 py-1">
			<Spinner />
			{t("added.moods.changing")}
		</p>
	{/if}
	<Button size="lg" variant="secondary" href="/settings/moods/new">
		<PlusIcon weight="bold" class="size-5" />
		{t("added.moods.new")}
	</Button>
	<p class="text-center text-sm text-muted-foreground">
		{t("added.moods.onlyYou")}
	</p>
	{@render others()}
	{@render whole(profile)}
{/if}

{#if seen !== null && profile !== null}
	{@const mood = seen}
	<MoodPreview
		bind:open={previewing}
		{mood}
		{profile}
		worn={mood.id === worn?.id}
		{tagLabel}
		onedit={() => {
			previewing = false;
			void goto(`/settings/moods/${mood.id}`);
		}}
		main={mood.id === worn?.id
			? undefined
			: {
					label: t("added.moods.use", { name: mood.name }),
					onclick: () => {
						previewing = false;
						if (mood.rest) asking = mood;
						else void use(mood);
					},
				}}
	/>
{/if}

<AlertDialog.Root
	bind:open={() => asking !== null, (open) => !open && (asking = null)}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.moods.whole.ask")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.moods.whole.askDescription")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action onclick={() => asking && void use(asking)}>
				{t("added.moods.whole.replace")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>

<ResponsiveDialog.Root bind:open={naming}>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex flex-col gap-4">
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.moods.whole.save")}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{t("added.moods.whole.nameHint")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body class="pb-4" drawerClass="px-4">
				<form
					class="flex flex-col gap-4"
					onsubmit={(event) => {
						event.preventDefault();
						if (profile !== null && wholeName.trim() !== "")
							void saveWhole(profile, wholeName);
					}}
				>
					<TextField
						label={t("added.moods.name")}
						bind:value={wholeName}
						maxLength={LONGEST_MOOD_NAME}
						placeholder={t("added.moods.namePlaceholder")}
					/>
					<Button
						type="submit"
						size="lg"
						disabled={wholeName.trim() === ""}
					>
						{t("added.moods.save")}
					</Button>
				</form>
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>

<MoodResult
	{result}
	onKeep={() => (result = null)}
	onBack={(before) => void goBack(before)}
/>
