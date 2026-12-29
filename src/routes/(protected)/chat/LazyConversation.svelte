<script lang="ts">
	import { untrack } from "svelte";

	import { observeIntersection } from "#lib/util/observe-intersection.ts";
	import type { Conversation as ConversationType } from "#lib/model/messaging/conversations.ts";
	import type { SelectionSet } from "#lib/util/selection.svelte.ts";
	import Conversation from "./Conversation.svelte";
	import type { MountQueue, MountTicket } from "./mount-queue";
	import { lastRowHeight, rememberRowHeight } from "./row-heights.ts";

	let {
		conversation,
		eager,
		queue,
		selection = null,
		onEnterSelection,
		onRequestDelete,
	}: {
		conversation: ConversationType;
		eager: boolean;
		queue: MountQueue;
		selection?: SelectionSet<string> | null;
		onEnterSelection?: () => void;
		onRequestDelete?: () => void;
	} = $props();

	let mounted = $state(untrack(() => eager));
	let ticket: MountTicket | null = null;
	const conversationId = $derived(conversation.data.conversationId);
	const knownHeight = $derived(lastRowHeight(conversationId));

	function enqueue(node: HTMLElement) {
		const queued = queue.add({ node, mount: () => (mounted = true) });
		ticket = queued;
		return () => queued.cancel();
	}

	function promoteInView(node: HTMLElement) {
		return observeIntersection(node, {
			handle: () => ticket?.promote({ inView: true }),
			once: true,
		}).destroy;
	}
</script>

{#if mounted}
	<div {@attach rememberRowHeight(conversationId)}>
		<Conversation
			{conversation}
			{selection}
			{onEnterSelection}
			{onRequestDelete}
		/>
	</div>
{:else}
	<div role="row">
		<div
			role="gridcell"
			data-slot="conversation-placeholder"
			aria-busy="true"
			class="box-content h-24 shrink-0 rounded-2xl border border-transparent bg-muted/30"
			style:box-sizing={knownHeight === null ? null : "border-box"}
			style:height={knownHeight === null ? null : `${knownHeight}px`}
			onfocus={() => ticket?.promote({ inView: true })}
			{@attach enqueue}
			{@attach promoteInView}
			use:observeIntersection={{
				handle: () => ticket?.promote(),
				rootMargin: "600px",
				once: true,
			}}
		></div>
	</div>
{/if}
