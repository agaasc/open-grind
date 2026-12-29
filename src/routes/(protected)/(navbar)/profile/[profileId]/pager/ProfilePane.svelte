<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import ArrowClockwiseIcon from "phosphor-svelte/lib/ArrowClockwiseIcon";
	import { untrack } from "svelte";

	import { unblockUser } from "#lib/api/browse/blocks.ts";

	import {
		BlockedProfileError,
		HiddenProfileError,
		isUnviewableProfileError,
		ProfileUnavailableError,
	} from "#lib/api/users/profiles.ts";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import DataRefreshControl from "#lib/components/feedback/DataRefreshControl.svelte";
	import NotFound from "#lib/components/feedback/NotFound.svelte";
	import PageTitle from "#lib/components/shared/PageTitle.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Skeleton } from "#lib/components/ui/skeleton/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { OWN_PICTURE, ownPhoto } from "#lib/details/picture.ts";
	import { scrollsToTopOnStatusBarTap } from "#lib/platform/status-bar-tap.ts";
	import type { RenderedGridProfile } from "#lib/grid/grid.ts";
	import {
		savedMedias,
		savedProfiles,
	} from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import BlockedProfile from "../BlockedProfile.svelte";
	import ProfileBottomNavBar from "../bottom-nav/ProfileBottomNavBar.svelte";
	import FavoriteNoteButton from "../favorite-note/FavoriteNoteButton.svelte";
	import HiddenProfile from "../HiddenProfile.svelte";
	import { holdsStillHere, holdsStillOnPull } from "../hold-still-on-pull";
	import ImageCarousel from "../ImageCarousel.svelte";
	import { goneProfile } from "../gone-profile";
	import {
		applyViewabilityChange,
		ProfileState,
	} from "../profile-state.svelte";
	import ProfileBody from "../ProfileBody.svelte";
	import ProfilePreview from "../ProfilePreview.svelte";
	import ProfileTopNavBar from "../top-nav/ProfileTopNavBar.svelte";

	let {
		profileState,
		position,
		active,
		leaving,
		row,
		heroHash,
	}: {
		profileState: ProfileState;
		position: number;
		active: boolean;
		leaving: boolean;
		row: RenderedGridProfile | null;
		heroHash: string | null;
	} = $props();

	const holdsStill = holdsStillHere();

	let scroller = $state<HTMLElement | null>(null);

	const error = $derived(profileState.error);
	const saved = $derived(savedProfiles.of(profileState.profileId));
	/** Who took it away, null while Grindr shows it. */
	const goneBy = $derived.by(() => {
		if (!extra("gone")) return null;
		if (error instanceof BlockedProfileError)
			return error.blockedByUs ? "us" : "them";
		return error instanceof ProfileUnavailableError ? "nobody" : null;
	});
	/** The same page with what this device knows. */
	const gone = $derived.by(() => {
		if (saved === null || goneBy === null) return null;
		const { profileId, ourProfileId } = profileState;
		const known = goneProfile({ saved, ourProfileId });
		if (known === null) return null;
		return untrack(
			() =>
				new ProfileState({
					...{ profileId, ourProfileId },
					fetched: { profile: known, note: null },
				}),
		);
	});
	const shown = $derived(gone ?? profileState);
	const profile = $derived(shown.profile);
	const unblock = () =>
		void applyViewabilityChange({
			change: () => profileState.markViewable(),
			request: () => unblockUser({ profileId: profileState.profileId }),
			failureLabel: t("common.viewability.errors.unblockFailed"),
		});
	const ourProfile = $derived(profileState.isOurProfile);
	const scrollerHooks = $derived(
		active ? { "data-slot": "profile-scroller" } : { tabindex: -1 },
	);
	const showsBottomBar = $derived(profile !== null && !ourProfile);
	const showsErrorScreen = $derived(
		gone === null &&
			error !== null &&
			(row === null || isUnviewableProfileError(error)),
	);
	const titleName = $derived.by(() => {
		if (showsErrorScreen) return null;
		return nameFor(
			profileState.profileId,
			profile === null ? row?.displayName : profile.displayName,
		);
	});
	const locked = $derived(profile?.profileType === "PARTIAL");
	const mainPhotoHash = $derived(profile?.profileImageMediaHash ?? heroHash);
	const onGrindr = $derived.by(() => {
		const kept =
			gone !== null && saved !== null ? savedMedias(saved) : null;
		if (kept !== null) return kept;
		if (profile && (!locked || profile.medias.length > 0)) {
			return profile.medias;
		}
		if (mainPhotoHash === null) {
			return [];
		}
		return [
			{ mediaHash: mainPhotoHash, takenOnGrindr: null, createdAt: null },
		];
	});
	/** The one we chose comes first, his own follow. */
	const medias = $derived.by(() => {
		const src = ourProfile ? null : ownPhoto(profileState.profileId);
		return src === null
			? onGrindr
			: [
					{
						...{ mediaHash: OWN_PICTURE, src },
						...{ takenOnGrindr: null, createdAt: null },
					},
					...onGrindr,
				];
	});
</script>

{#if active}
	<PageTitle page={titleName ?? t("profile.page.title")} />
{/if}
<section
	data-slot="profile-pane"
	aria-hidden={active ? undefined : "true"}
	inert={leaving}
	class="absolute inset-y-0 w-full bg-background contain-strict"
	style:left="{position * 100}%"
>
	{#if showsErrorScreen}
		<main
			inert={!active}
			tabindex="-1"
			class="flex size-full overflow-y-auto pb-(--nav-height) outline-none"
		>
			{#if error instanceof BlockedProfileError}
				<BlockedProfile
					profileId={profileState.profileId}
					blockedByUs={error.blockedByUs}
					markViewable={() => profileState.markViewable()}
				/>
			{:else if error instanceof HiddenProfileError}
				<HiddenProfile
					profileId={profileState.profileId}
					changingViewability={profileState.changingViewability}
					markViewable={() => profileState.markViewable()}
				/>
			{:else if error instanceof ProfileUnavailableError}
				<NotFound />
			{:else}
				<ApiErrorDisplay
					{error}
					onRetry={() => profileState.retry()}
					class="m-auto"
				/>
			{/if}
		</main>
	{:else}
		{#if active}
			<DataRefreshControl
				container={scroller}
				updating={profileState.refreshing}
				failed={profileState.refreshFailed}
				position="top"
				onrefresh={() => profileState.refresh()}
			/>
		{/if}
		<div
			bind:this={scroller}
			{...scrollerHooks}
			class={[
				"@container h-full overflow-x-hidden overflow-y-auto overscroll-contain overscroll-x-auto",
				{
					"[scrollbar-gutter:stable]": holdsStill,
					"scroll-pb-nav-clear-above-safe-area": !showsBottomBar,
					"scroll-pb-profile-bar-clear": showsBottomBar,
				},
			]}
			{@attach active && scrollsToTopOnStatusBarTap}
		>
			<main
				inert={!active}
				tabindex="-1"
				data-refresh-content
				class="relative mx-auto min-h-overscrollable w-full max-w-200 outline-none"
			>
				<div
					data-slot="profile-photo-row"
					class={[
						"relative",
						{
							"before:absolute before:inset-x-[calc(50%-50cqw)] before:inset-y-0":
								holdsStill,
						},
					]}
					{@attach holdsStillOnPull}
				>
					{#if profile || medias.length > 0}
						<ImageCarousel
							{medias}
							own={ourProfile}
							{locked}
							onreply={profile &&
							!ourProfile &&
							active &&
							gone === null
								? (reply) => {
										if (active && !leaving)
											void profileState.replyToPhoto(
												reply,
											);
									}
								: undefined}
						/>
					{:else}
						<Skeleton
							class="aspect-3/4 h-auto max-h-photo w-full rounded-none"
						/>
					{/if}
				</div>
				{#if profile?.isFavorite && shown.note && !ourProfile}
					<FavoriteNoteButton
						profileId={profile.profileId}
						note={shown.note}
						onSave={(note) => shown.setNote(note)}
					/>
				{/if}
				<ProfileTopNavBar
					profileId={profileState.profileId}
					{ourProfile}
					{profile}
					changingViewability={profileState.changingViewability}
					markBlocked={() => profileState.markBlocked()}
					markHidden={() => profileState.markHidden()}
					onUnblock={goneBy === "us" ? unblock : undefined}
					onFavorite={(isFavorite) => shown.setFavorite(isFavorite)}
				/>
				{#if profile}
					<ProfileBody
						profileState={shown}
						gone={gone !== null && saved !== null && goneBy !== null
							? { by: goneBy, at: saved.seenAt }
							: null}
					/>
				{:else if row}
					<ProfilePreview {row} {ourProfile} />
					{#if error}
						<div class="flex justify-center">
							<Button
								variant="secondary"
								size="icon-lg"
								aria-label={t("common.actions.retry")}
								onclick={() => profileState.retry()}
							>
								<ArrowClockwiseIcon weight="bold" />
							</Button>
						</div>
					{/if}
				{:else}
					<div
						class={[
							"flex max-w-full flex-col gap-3.5 p-4",
							{ "pb-24": ourProfile, "pb-40": !ourProfile },
						]}
					>
						<Skeleton class="h-6 w-40 max-w-full" />
						<Skeleton class="h-3 w-30 max-w-full" />
						<Skeleton class="mt-0.5 h-3 w-50 max-w-full" />
						<div class="mt-2 flex flex-wrap gap-1">
							{#each [10, 12, 18, 16, 15] as w, i (i)}
								<Skeleton
									class="h-4.5 w-(--w)"
									--w="calc(var(--spacing) * {w})"
								/>
							{/each}
						</div>
						<Skeleton class="mt-2.25 h-27 w-full rounded-4xl" />
					</div>
				{/if}
			</main>
		</div>
		{#if profile}
			<ProfileBottomNavBar
				ourProfileId={profileState.ourProfileId}
				profileId={profile.profileId}
				tapType={profile.tapType}
				{active}
				gone={gone !== null}
				onTap={(tapType) => profileState.setTap(tapType)}
				onAlreadyTapped={() => profileState.refresh()}
			/>
		{/if}
	{/if}
</section>
