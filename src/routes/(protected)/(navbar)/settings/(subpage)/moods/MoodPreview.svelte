<script lang="ts">
	import ArrowLeftIcon from "phosphor-svelte/lib/ArrowLeftIcon";
	import ArrowRightIcon from "phosphor-svelte/lib/ArrowRightIcon";
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import EyeIcon from "phosphor-svelte/lib/EyeIcon";
	import { untrack } from "svelte";

	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import PageIndicator from "#lib/components/shared/PageIndicator.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatInteger, formatList } from "#lib/i18n/format.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import {
		type Profile,
		sexualPositions,
		sexualPositionSchema,
	} from "#lib/model/users/profiles.ts";
	import { moodChanges, type MoodPart } from "#lib/moods/changes.ts";
	import { gridNow, showInGrid, showsInGrid } from "#lib/moods/grid.ts";
	import {
		copySrc,
		type Looks,
		looksOf,
		type Mood,
	} from "#lib/moods/model.ts";
	import { profileMediaUrl } from "#lib/util/media.ts";
	import { lookingForOptions } from "../profile/options";
	import { describeMoodGrid } from "./describe-grid";

	let {
		open = $bindable(),
		mood,
		profile,
		worn = false,
		tagLabel,
		onedit,
		main,
	}: {
		open: boolean;
		mood: Mood;
		profile: Profile;
		/** It is on the profile now. */
		worn?: boolean;
		tagLabel: (key: string) => string | undefined;
		onedit: () => void;
		/** What else can be done with it, absent when it is on. */
		main?: { label: string; onclick: () => void } | undefined;
	} = $props();

	let changes = $state(false);
	let shownPhoto = $state(0);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			changes = false;
			shownPhoto = 0;
		});
	});

	const now = $derived(looksOf(profile));
	const looks = $derived<Looks>({
		...mood,
		photos: mood.photos.length > 0 ? mood.photos : now.photos,
	});
	const differs = $derived(moodChanges(mood, profile));
	const title = $derived(mood.name.trim() || t("added.moods.untitled"));
	const age = $derived(
		typeof mood.rest?.["age"] === "number" ? mood.rest["age"] : profile.age,
	);
	const showsAge = $derived(mood.rest?.["showAge"] ?? profile.showAge);
	const nameAndAge = $derived(
		[looks.displayName.trim(), showsAge && age ? formatInteger(age) : ""]
			.filter((part) => part !== "")
			.join(", "),
	);
	const showsPosition = $derived(
		mood.rest?.["showPosition"] ?? profile.showPosition,
	);

	const LABELS: Record<MoodPart, PlainMessageKey> = {
		photos: "settings.profile.sections.photos",
		displayName: "added.moods.onGrindr",
		sexualPosition: "settings.profile.fields.position",
		aboutMe: "settings.profile.fields.aboutMe",
		profileTags: "settings.profile.fields.tags",
		lookingFor: "settings.profile.fields.lookingFor",
	};
	const REST: Record<string, PlainMessageKey> = {
		age: "settings.profile.fields.age",
		showAge: "settings.profile.fields.showAge",
		showPosition: "settings.profile.fields.showPosition",
		height: "settings.profile.fields.height",
		weight: "settings.profile.fields.weight",
		bodyType: "settings.profile.fields.bodyType",
		genders: "settings.profile.fields.gender",
		pronouns: "settings.profile.fields.pronouns",
		grindrTribes: "settings.profile.fields.myTribes",
		showTribes: "settings.profile.fields.showTribes",
		ethnicity: "settings.profile.fields.ethnicity",
		relationshipStatus: "settings.profile.fields.relationshipStatus",
		meetAt: "settings.profile.fields.meetAt",
		nsfw: "settings.profile.fields.acceptNsfwPics",
		tribesImInto: "settings.profile.fields.tribesImInto",
		hivStatus: "settings.profile.fields.hivStatus",
		lastTestedDate: "settings.profile.fields.lastTested",
		sexualHealth: "settings.profile.fields.sexualHealthPractices",
		vaccines: "settings.profile.fields.vaccines",
	};
	const restNames = $derived([
		...new Set(
			differs.rest.map((key) =>
				t(REST[key] ?? "added.moods.view.otherDetails"),
			),
		),
	]);
	const grid = $derived(
		mood.grid && !showsInGrid(mood.grid) ? mood.grid : null,
	);
	const nothing = $derived(
		differs.changed.length === 0 &&
			differs.rest.length === 0 &&
			grid === null,
	);

	const srcOf = (mediaHash: string) => {
		const copy = mood.copies?.[mediaHash];
		return copy === undefined
			? profileMediaUrl({ mediaHash, size: "full" })
			: copySrc(copy);
	};
	const positionOf = ({ sexualPosition }: Looks): string | null => {
		const { data } = sexualPositionSchema.safeParse(sexualPosition);
		return data === undefined ? null : sexualPositions[data];
	};
	const lookingFor = ({ lookingFor: wanted }: Looks): string =>
		formatList(
			lookingForOptions
				.filter(({ value }) => wanted.includes(value))
				.map(({ label }) => label),
		);
	function say(part: MoodPart, of: Looks): string {
		const text = {
			photos: () => "",
			displayName: () => of.displayName,
			sexualPosition: () => positionOf(of) ?? "",
			aboutMe: () => of.aboutMe,
			profileTags: () =>
				formatList(of.profileTags.map((tag) => tagLabel(tag) ?? tag)),
			lookingFor: () => lookingFor(of),
		}[part]();
		return text.trim() || t("added.moods.noProfileName");
	}
</script>

{#snippet pictures(of: Looks)}
	<span class="flex flex-wrap gap-1.5">
		{#each of.photos as mediaHash (mediaHash)}
			<img
				src={srcOf(mediaHash)}
				alt=""
				class="h-14 w-11 rounded-lg object-cover"
			/>
		{:else}
			{t("added.moods.noProfileName")}
		{/each}
	</span>
{/snippet}

{#snippet line(label: string, before: string, after: string)}
	<div class="flex flex-col gap-1.5 border-b py-3 last:border-0">
		<span class="text-sm text-muted-foreground">{label}</span>
		<div class="flex items-center gap-2.5">
			<span class="min-w-0 flex-1 wrap-anywhere text-muted-foreground">
				{before}
			</span>
			<ArrowRightIcon class="size-4.5 shrink-0 text-primary" />
			<span class="min-w-0 flex-1 font-semibold wrap-anywhere">
				{after}
			</span>
		</div>
	</div>
{/snippet}

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex h-[92dvh] max-h-[92dvh] flex-col">
			<ResponsiveDialog.Header>
				<div class="relative">
					<Button
						variant="ghost"
						size="icon-lg"
						class="absolute start-0 top-1/2 z-10 -translate-y-1/2"
						aria-label={t("added.phones.back")}
						onclick={() => (open = false)}
					>
						<ArrowLeftIcon class="size-5.5" />
					</Button>
					<ResponsiveDialog.Title class="truncate px-12 text-center">
						{title}
					</ResponsiveDialog.Title>
				</div>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto py-2"
				drawerClass="px-4"
				data-autofocus
				data-slot="mood-preview"
			>
				{#if worn}
					<p
						role="status"
						class="flex min-h-12 shrink-0 items-center gap-2 rounded-2xl border border-primary px-4 font-semibold text-primary"
					>
						<CheckIcon weight="bold" class="size-5" />
						{t("added.moods.active")}
					</p>
				{:else}
					<p
						class="flex shrink-0 items-center gap-2 rounded-2xl bg-primary/15 px-3.5 py-3 text-sm font-medium"
					>
						<EyeIcon
							weight="bold"
							class="size-5 shrink-0 text-primary"
						/>
						{t("added.moods.view.note")}
					</p>
					<div
						role="group"
						aria-label={t("added.moods.view.label")}
						class="flex shrink-0 rounded-full bg-muted p-1"
					>
						{#each [false, true] as value (value)}
							<button
								type="button"
								aria-pressed={changes === value}
								onclick={() => (changes = value)}
								class="min-h-11 flex-1 rounded-full text-sm font-semibold aria-pressed:bg-foreground/20"
							>
								{value
									? t("added.moods.view.changes")
									: t("added.moods.view.others")}
							</button>
						{/each}
					</div>
				{/if}
				{#if changes}
					{#if nothing}
						<p class="rounded-2xl bg-muted/50 p-4">
							{t("added.moods.view.nothing")}
						</p>
					{:else}
						<div
							class="flex shrink-0 flex-col rounded-2xl bg-muted/50 px-4 py-1"
							data-slot="mood-changes"
						>
							<div
								class="flex gap-7 pt-3 pb-0.5 text-sm font-semibold"
							>
								<span class="flex-1 text-muted-foreground">
									{t("added.moods.view.now")}
								</span>
								<span
									class="min-w-0 flex-1 truncate text-primary"
								>
									{t("added.moods.view.with", {
										name: title,
									})}
								</span>
							</div>
							{#each differs.changed as part (part)}
								{#if part === "photos"}
									<div
										class="flex flex-col gap-1.5 border-b py-3 last:border-0"
									>
										<span
											class="text-sm text-muted-foreground"
										>
											{t(LABELS.photos)}
										</span>
										<div class="flex items-center gap-2.5">
											<div class="flex-1">
												{@render pictures(now)}
											</div>
											<ArrowRightIcon
												class="size-4.5 shrink-0 text-primary"
											/>
											<div class="flex-1">
												{@render pictures(looks)}
											</div>
										</div>
									</div>
								{:else}
									{@render line(
										t(LABELS[part]),
										say(part, now),
										say(part, looks),
									)}
								{/if}
							{/each}
							{#if grid !== null}
								{@render line(
									t("added.moods.view.browse"),
									describeMoodGrid(gridNow()),
									describeMoodGrid(grid),
								)}
							{/if}
							{#if restNames.length > 0}
								<p class="py-3">
									<span
										class="block text-sm text-muted-foreground"
									>
										{t("added.moods.view.also")}
									</span>
									{formatList(restNames)}
								</p>
							{/if}
						</div>
						<p class="px-1 text-sm text-muted-foreground">
							{t("added.moods.view.same", {
								parts: formatList([
									...differs.same.map((part) =>
										t(LABELS[part]),
									),
									t("added.moods.view.else"),
								]),
							})}
						</p>
					{/if}
				{:else}
					<div
						class="relative aspect-6/5 shrink-0 overflow-hidden rounded-3xl bg-muted"
					>
						<div
							class="flex size-full snap-x snap-mandatory overflow-x-auto"
							data-vaul-no-drag
							data-slot="mood-photos"
							onscroll={({ currentTarget }) =>
								(shownPhoto =
									Math.abs(currentTarget.scrollLeft) /
									Math.max(1, currentTarget.clientWidth))}
						>
							{#each looks.photos as mediaHash (mediaHash)}
								<img
									src={srcOf(mediaHash)}
									alt=""
									class="size-full shrink-0 snap-center object-cover"
								/>
							{:else}
								<UserAvatar
									mediaHash={null}
									own
									class="size-full"
									size="lg"
								/>
							{/each}
						</div>
						<PageIndicator
							count={looks.photos.length}
							position={shownPhoto}
							orientation="horizontal"
							class="absolute bottom-3 left-1/2 -translate-x-1/2"
						/>
					</div>
					<div class="flex flex-col gap-0.5">
						<span
							class="text-2xl font-semibold wrap-anywhere"
							translate="no"
						>
							{nameAndAge}
						</span>
						{#if showsPosition && positionOf(looks) !== null}
							<span class="font-medium text-primary">
								{positionOf(looks)}
							</span>
						{/if}
					</div>
					{#if looks.aboutMe.trim() !== ""}
						<p
							class="whitespace-pre-wrap wrap-anywhere"
							translate="no"
						>
							{looks.aboutMe}
						</p>
					{/if}
					{#if looks.profileTags.length > 0}
						<div class="flex flex-wrap gap-1.5">
							{#each looks.profileTags as tag (tag)}
								<span
									class="rounded-full bg-muted px-3 py-1 text-sm"
								>
									{tagLabel(tag) ?? tag}
								</span>
							{/each}
						</div>
					{/if}
					{#if looks.lookingFor.length > 0}
						<p class="text-sm">
							<span class="text-muted-foreground">
								{t(LABELS.lookingFor)}:
							</span>
							{lookingFor(looks)}
						</p>
					{/if}
				{/if}
				{#if worn && grid !== null}
					<Button
						size="lg"
						variant="secondary"
						onclick={() => showInGrid(grid)}
					>
						{t("added.moods.grid.apply")}
					</Button>
				{/if}
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer class="flex-row">
				<Button
					size="lg"
					variant="secondary"
					class="flex-1"
					onclick={onedit}
				>
					{t("added.moods.change")}
				</Button>
				{#if main !== undefined}
					<Button size="lg" class="flex-2" onclick={main.onclick}>
						<span class="truncate">{main.label}</span>
					</Button>
				{/if}
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
