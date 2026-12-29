<script lang="ts">
	import ChatIcon from "phosphor-svelte/lib/ChatIcon";
	import { onMount } from "svelte";

	import { signedInProfileIdSnapshot } from "#lib/api/current-session.ts";
	import {
		BlockedProfileError,
		getProfile,
		isUnviewableProfileError,
	} from "#lib/api/users/profiles.ts";
	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import { conversationIdFor } from "#lib/chat/conversation-id.ts";
	import DistanceFormatted from "#lib/components/profile/DistanceFormatted.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import { goneNames } from "#lib/private-history/describe.ts";
	import {
		type GoneProfile,
		linkedProfiles,
	} from "#lib/private-history/linked-profile.ts";
	import OnlineStatus from "../../../../profile/[profileId]/OnlineStatus.svelte";

	let { profileId }: { profileId: number } = $props();

	const known = $derived(linkedProfiles()(profileId));
	let profile = $state.raw<Profile | null>(null);
	let missing = $state.raw<GoneProfile | null>(null);

	$effect(() => {
		profile = null;
		missing = null;
		let current = true;
		getProfile(profileId).then(
			(found) => {
				if (current) profile = found;
			},
			(error: unknown) => {
				if (!current) return;
				// Without a connection, what is known here has to do.
				if (!isUnviewableProfileError(error)) {
					console.warn(error);
					return;
				}
				missing = !(error instanceof BlockedProfileError)
					? "nobody"
					: error.blockedByUs
						? "us"
						: "them";
			},
		);
		return () => (current = false);
	});
	onMount(() => {
		oldChats.load().catch((error: unknown) => console.error(error));
	});

	/** Grindr shows him now, whatever was noted before. */
	const gone = $derived(profile !== null ? null : (known.gone ?? missing));
	const name = $derived(
		nameFor(profileId, profile?.displayName || known.name),
	);
	const age = $derived(profile?.age ?? known.age);
	const ourProfileId = signedInProfileIdSnapshot();
	const conversationId = $derived(
		ourProfileId === null
			? null
			: conversationIdFor({ profileId, ourProfileId }),
	);
	const hasChat = $derived(
		conversationId !== null &&
			ourProfileId !== null &&
			(chatCache()?.chat(conversationId) !== undefined ||
				oldChats
					.account(ourProfileId)
					?.chats.some(({ id }) => id === conversationId) === true),
	);
	const showsProfile = $derived(gone === null || known.kept);
	const showsChat = $derived(
		conversationId !== null && (gone === null || hasChat),
	);
</script>

<section
	data-slot="linked-profile"
	class={[
		"flex flex-col gap-3.5 rounded-3xl border bg-card p-4",
		gone === null && "border-primary/30",
	]}
>
	<h3 class="text-sm font-medium text-muted-foreground">
		{t("added.private.person.profile.title")}
	</h3>
	<div class="flex items-center gap-3.5">
		<UserAvatar
			{profileId}
			mediaHash={profile?.medias[0]?.mediaHash ?? known.photo}
			saved={profile === null ? known.face : null}
			class="size-15 shrink-0 overflow-hidden rounded-2xl"
		/>
		<div class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="truncate text-lg font-semibold">
				<span translate="no">
					{name ||
						t("added.private.person.linkId", {
							id: String(profileId),
						})}</span
				>{age === null ? "" : `, ${formatInteger(age)}`}
			</span>
			{#if gone !== null}
				<span class="text-sm text-muted-foreground">
					{t(goneNames[gone])}
				</span>
			{:else if profile !== null}
				<span class="flex flex-wrap items-center gap-x-3 text-sm">
					<OnlineStatus
						onlineUntil={profile.onlineUntil ?? null}
						seen={profile.seen}
					/>
					{#if profile.distance !== null}
						<span class="text-muted-foreground">
							<DistanceFormatted distance={profile.distance} />
						</span>
					{/if}
				</span>
			{/if}
		</div>
	</div>
	{#if gone !== null && (known.kept || hasChat)}
		<p class="text-sm text-muted-foreground">
			{t("added.private.person.profile.kept")}
		</p>
	{/if}
	{#if showsProfile || showsChat}
		<div class="flex gap-2.5">
			{#if showsProfile}
				<Button size="lg" class="flex-1" href="/profile/{profileId}">
					{t(
						gone === null
							? "added.private.person.profile.open"
							: "added.private.person.profile.saved",
					)}
				</Button>
			{/if}
			{#if showsChat}
				<Button
					size="lg"
					variant="secondary"
					class="flex-1"
					href="/chat/{conversationId}"
				>
					<ChatIcon weight="bold" />
					{t(
						gone === null
							? "added.private.person.profile.chat"
							: "added.private.person.profile.savedChat",
					)}
				</Button>
			{/if}
		</div>
	{/if}
</section>
