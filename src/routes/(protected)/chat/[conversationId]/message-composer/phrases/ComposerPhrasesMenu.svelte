<script lang="ts">
	import PhrasesMenu from "#lib/components/phrases/PhrasesMenu.svelte";
	import { draftFromMessage } from "#lib/model/messaging/messages.ts";
	import { phrasesOf } from "#lib/phrases/phrases.svelte.ts";
	import { getConversationState } from "../../conversation-state.svelte";
	import { getMessageComposerContext } from "../message-composer-context.svelte";

	let {
		open = $bindable(),
		onCloseAutoFocus,
	}: { open: boolean; onCloseAutoFocus?: (event: Event) => void } = $props();

	const composer = getMessageComposerContext();
	const conversationState = getConversationState();
	const phrases = $derived(phrasesOf(conversationState().ourProfileId));

	let picked = $state.raw<string | null>(null);

	async function send(text: string) {
		await composer().sendMessages([
			draftFromMessage({ type: "Text", body: { text } }),
		]);
	}
</script>

<PhrasesMenu
	bind:open
	{phrases}
	onsend={send}
	onpick={(text) => (picked = text)}
	onCloseAutoFocus={(event) => {
		if (picked === null) {
			onCloseAutoFocus?.(event);
			return;
		}
		event.preventDefault();
		composer().takeText?.(picked);
		picked = null;
	}}
/>
