<script lang="ts">
	import ClockIcon from "phosphor-svelte/lib/ClockIcon";
	import { untrack } from "svelte";
	import { SvelteSet } from "svelte/reactivity";

	import { unblockUser } from "#lib/api/browse/blocks.ts";
	import { matureContentCovered } from "#lib/components/mature-content/mature-content.ts";
	import MatureContentCover from "#lib/components/mature-content/MatureContentCover.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { infoOf, type SavedProfile } from "#lib/saved-profiles/model.ts";
	import { savedPhotos } from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import {
		applyViewabilityChange,
		type PendingViewabilityChange,
		ProfileState,
	} from "./profile-state.svelte";
	import ProfileBody from "./ProfileBody.svelte";
	import ProfileHeading from "./ProfileHeading.svelte";

	let {
		saved,
		by,
		ourProfileId,
		markViewable,
	}: {
		saved: SavedProfile;
		/** Who blocked whom, or nobody as far as Grindr says. */
		by: "us" | "them" | "nobody";
		ourProfileId: number;
		markViewable: () => PendingViewabilityChange;
	} = $props();

	/** Without a copy, and Grindr has it no longer. */
	const broken = new SvelteSet<string>();
	const photos = $derived(
		savedPhotos(saved).filter((photo) => !broken.has(photo)),
	);
	const covered = $derived(matureContentCovered());
	/** Only what was saved, so nothing is asked of Grindr. */
	const profileState = untrack(() => {
		const profile = infoOf(saved);
		return profile === null
			? null
			: new ProfileState({
					...{ profileId: saved.id, ourProfileId },
					fetched: { profile, note: null },
				});
	});
	const why = {
		us: "added.savedProfiles.byUs",
		them: "added.savedProfiles.byThem",
		nobody: "added.savedProfiles.byNobody",
	} as const;
</script>

<div
	data-slot="kept-profile"
	class="mx-auto flex min-h-full w-full max-w-200 flex-col"
>
	{#if photos.length > 0}
		<div class="relative">
			<ul class="flex snap-x snap-mandatory no-scrollbar overflow-x-auto">
				{#each photos as photo, index (photo)}
					<li class="w-full shrink-0 snap-center">
						<img
							src={photo}
							alt={t("added.savedProfiles.photo", {
								number: String(index + 1),
							})}
							onerror={() => broken.add(photo)}
							class="aspect-3/4 max-h-photo w-full object-cover"
						/>
					</li>
				{/each}
			</ul>
			{#if covered}
				<MatureContentCover />
			{/if}
		</div>
	{:else}
		<div class="h-24 shrink-0"></div>
	{/if}
	<div class="px-4 pt-4">
		<div
			class="flex items-center gap-3 rounded-3xl border bg-secondary/40 px-4 py-3.5"
		>
			<ClockIcon class="size-6 shrink-0 text-primary" />
			<div class="flex min-w-0 flex-1 flex-col gap-0.5">
				<span class="font-medium">
					{t("added.savedProfiles.savedOn", {
						date: formatDate({
							date: saved.seenAt,
							preset: "monthDayYear",
						}),
					})}
				</span>
				<span class="text-sm text-muted-foreground">
					{t(why[by])}
				</span>
			</div>
			{#if by === "us"}
				<Button
					variant="secondary"
					class="h-11 rounded-full"
					onclick={() =>
						applyViewabilityChange({
							change: markViewable,
							request: () => unblockUser({ profileId: saved.id }),
							failureLabel: t(
								"common.viewability.errors.unblockFailed",
							),
						})}
				>
					{t("profile.blocked.unblock")}
				</Button>
			{/if}
		</div>
	</div>
	{#if profileState !== null}
		<ProfileBody {profileState} />
	{:else}
		<div class="p-4">
			<ProfileHeading displayName={saved.name} age={saved.age} />
		</div>
	{/if}
</div>
