<script lang="ts">
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";

	import { sharedWithUs } from "#lib/chat/shared-with-us.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { getConversationState } from "../conversation-state.svelte";

	let { onclick }: { onclick: () => void } = $props();

	const conversation = $derived(getConversationState()());
	const profileId = $derived(conversation.profile?.profileId ?? null);
	const albums = $derived(
		profileId === null ? [] : sharedWithUs.by(profileId),
	);
	/** Changes when he shares another one, or takes one back. */
	const latest = $derived(
		conversation.messages
			.flatMap((message) =>
				(message.type === "Album" ||
					message.type === "ExpiringAlbum" ||
					message.type === "ExpiringAlbumV2") &&
				message.senderId === profileId
					? `${message.messageId} ${message.body.isViewable}`
					: [],
			)
			.join(),
	);

	$effect(() => {
		if (profileId === null || conversation.loading) return;
		void latest;
		sharedWithUs
			.load(profileId)
			.catch((error: unknown) => console.warn(error));
	});
</script>

{#if albums.length > 0}
	<button
		type="button"
		data-slot="shared-albums-button"
		aria-label={t("added.sharedAlbums.open", { count: albums.length })}
		{onclick}
		class="relative me-2 grid size-12 shrink-0 place-items-center rounded-full"
	>
		<ImagesIcon class="size-7" />
		{#if albums.some(({ hasUnseenContent }) => hasUnseenContent)}
			<span class="absolute end-2 top-2 size-2.5 rounded-full bg-primary"
			></span>
		{/if}
	</button>
{/if}
