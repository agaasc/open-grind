<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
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
	import { gridNow, showInGrid, showsInGrid } from "#lib/moods/grid.ts";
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
	import { profileMediaUrl } from "#lib/util/media.ts";
	import { buildTagOptions } from "../profile/options";
	import { describeMoodGrid } from "./describe-grid";
	import MoodResult from "./MoodResult.svelte";

	const { data }: import("./$types").PageProps = $props();

	const profileId = $derived(data.ourProfileId);
	const moods = $derived(moodsOf(profileId));

	let profile = $state.raw<Profile | null>(null);
	let failed = $state(false);
	let tagLabel = $state.raw<(key: string) => string | undefined>(
		() => undefined,
	);
	let seenId = $state<string | null>(null);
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
	const seen = $derived(
		moods.find(({ id }) => id === seenId) ?? worn ?? moods[0] ?? null,
	);
	const photos = $derived(
		seen === null || seen.photos.length > 0
			? (seen?.photos ?? [])
			: (profile?.medias ?? []).map(({ mediaHash }) => mediaHash),
	);
	const position = $derived(
		sexualPositionSchema.safeParse(seen?.sexualPosition).data ?? null,
	);

	const elsewhere = $derived(moodsElsewhere(profileId));
	/** Asks what to call it, which is not the name on Grindr. */
	let naming = $state(false);
	let wholeName = $state("");
	/** Asks before a whole profile replaces the one there is. */
	let asking = $state.raw<Mood | null>(null);
	const srcOf = (mood: Mood | null, mediaHash: string) => {
		const copy = mood?.copies?.[mediaHash];
		return copy === undefined
			? profileMediaUrl({ mediaHash, size: "full" })
			: copySrc(copy);
	};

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
			seenId = mood.id;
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
			seenId = mood.id;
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
{:else if seen === null}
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
	<section
		aria-label={t("added.moods.preview")}
		data-slot="mood-preview"
		class="flex flex-col overflow-hidden rounded-2xl bg-card"
	>
		<div
			class="relative flex aspect-6/5 snap-x snap-mandatory overflow-x-auto bg-muted"
		>
			{#each photos as mediaHash (mediaHash)}
				<img
					src={srcOf(seen, mediaHash)}
					alt=""
					class="size-full shrink-0 snap-center object-cover"
				/>
			{:else}
				<UserAvatar mediaHash={null} own class="size-full" size="lg" />
			{/each}
		</div>
		<div class="flex flex-col gap-3 p-4">
			<div class="flex flex-col gap-0.5">
				<div class="flex items-start justify-between gap-2">
					<h2
						class="min-w-0 text-xl font-semibold wrap-anywhere"
						translate="no"
					>
						{seen.name}
					</h2>
					<Button
						variant="secondary"
						size="sm"
						href="/settings/moods/{seen.id}"
					>
						{t("added.moods.change")}
					</Button>
				</div>
				<span class="wrap-anywhere" data-slot="mood-profile-name">
					<span class="text-muted-foreground">
						{t("added.moods.profileName")}
					</span>
					{#if seen.displayName}
						<span translate="no">{seen.displayName}</span>
					{:else}
						{t("added.moods.noProfileName")}
					{/if}
				</span>
				{#if position !== null}
					<span class="font-medium text-primary">
						{sexualPositions[position]}
					</span>
				{/if}
				<span class="text-sm text-muted-foreground">
					{seen.photos.length === 0
						? t("added.moods.photosAsNow")
						: t("added.moods.photos", {
								count: seen.photos.length,
							})}{#if seen.rest}, {t(
							"added.moods.whole.badge",
						)}{/if}
				</span>
			</div>
			{#if seen.grid}
				<p class="text-sm" data-slot="mood-grid">
					<span class="text-muted-foreground">
						{t("added.moods.grid.shows")}
					</span>
					{describeMoodGrid(seen.grid)}
				</p>
			{/if}
			{#if seen.aboutMe !== ""}
				<p class="whitespace-pre-wrap wrap-anywhere" translate="no">
					{seen.aboutMe}
				</p>
			{/if}
			{#if seen.profileTags.length > 0}
				<div class="flex flex-wrap gap-1.5">
					{#each seen.profileTags as tag (tag)}
						<span class="rounded-full bg-muted px-3 py-1 text-sm">
							{tagLabel(tag) ?? tag}
						</span>
					{/each}
				</div>
			{/if}
		</div>
	</section>
	<div
		role="group"
		aria-label={t("added.moods.yours")}
		class="grid grid-cols-4 gap-2"
	>
		{#each moods as mood (mood.id)}
			{@const photo = mood.photos[0] ?? profile.medias[0]?.mediaHash}
			<button
				type="button"
				aria-pressed={mood.id === seen.id}
				disabled={busy}
				onclick={() => (seenId = mood.id)}
				class="relative flex flex-col gap-1 overflow-hidden rounded-xl border-2 border-transparent bg-card pb-2 text-sm font-medium aria-pressed:border-primary"
			>
				<UserAvatar
					mediaHash={photo ?? null}
					saved={photo !== undefined && mood.copies?.[photo]
						? copySrc(mood.copies[photo])
						: null}
					own
					class="aspect-square w-full *:rounded-none"
					size="lg"
				/>
				{#if mood.id === worn?.id}
					<span
						class="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground"
					>
						<CheckIcon weight="bold" class="size-3.5" />
					</span>
				{/if}
				<span class="w-full truncate px-1 text-center" translate="no">
					{mood.name}
				</span>
			</button>
		{/each}
		<a
			href="/settings/moods/new"
			class="flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border border-dashed text-sm font-medium"
		>
			<PlusIcon class="size-5" />
			{t("added.moods.new")}
		</a>
	</div>
	{#if seen.id === worn?.id}
		<div
			role="status"
			class="flex min-h-12 items-center justify-center gap-2 rounded-full border border-primary/50 font-medium text-primary"
		>
			<CheckIcon weight="bold" />
			{t("added.moods.active")}
		</div>
		{#if seen.grid && !showsInGrid(seen.grid)}
			{@const { grid } = seen}
			<Button
				size="lg"
				variant="secondary"
				onclick={() => showInGrid(grid)}
			>
				{t("added.moods.grid.apply")}
			</Button>
		{/if}
	{:else}
		<Button
			size="lg"
			aria-busy={busy}
			disabled={busy}
			onclick={() => {
				if (seen.rest) asking = seen;
				else void use(seen);
			}}
		>
			{#if busy}<Spinner />{/if}
			{busy
				? t("added.moods.changing")
				: t("added.moods.use", { name: seen.name })}
		</Button>
	{/if}
	{@render others()}
	{@render whole(profile)}
	<p class="text-center text-sm text-muted-foreground">
		{t("added.moods.onlyYou")}
	</p>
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
