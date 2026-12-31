<script lang="ts">
	import { goto } from "$app/navigation";
	import { page } from "$app/state";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { sharedFolder } from "#lib/archive/sync.svelte.ts";
	import { conversationIdFor } from "#lib/chat/conversation-id.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { shareAgain } from "#lib/people/share.svelte.ts";
	import { opensOwnDeeplink } from "#lib/push/own-deeplinks.ts";
	import { linkTo, neighbours } from "./neighbours";

	/** What MyMeets opens this app for. Nothing happens without a yes. */
	let { ourProfileId }: { ourProfileId: number } = $props();

	let linking = $state.raw<{ profileId: number; name: string } | null>(null);
	let codeKey = $state<string | null>(null);

	const idOf = (values: URLSearchParams): number | null =>
		Number(values.get("id")) || null;
	const show = (profileId: number) => void goto(`/profile/${profileId}`);

	onMount(() => {
		const stops = [
			opensOwnDeeplink("opengrind://profile", (values) => {
				const id = idOf(values);
				if (id !== null) show(id);
			}),
			opensOwnDeeplink("opengrind://chat", (values) => {
				const profileId = idOf(values);
				if (profileId !== null)
					void goto(
						`/chat/${conversationIdFor({ profileId, ourProfileId })}`,
					);
			}),
			opensOwnDeeplink("opengrind://link", (values) => {
				const profileId = idOf(values);
				if (profileId === null) return;
				linking = { profileId, name: values.get("name") ?? "" };
				show(profileId);
			}),
			opensOwnDeeplink("opengrind://share-code", (values) => {
				codeKey = values.get("key");
				// So that it finds everyone there as soon as it has the code.
				shareAgain();
				void sharedFolder.sync();
			}),
		];
		return () => stops.forEach((stop) => stop());
	});

	const asks = $derived(
		linking !== null &&
			page.url.pathname === `/profile/${linking.profileId}`,
	);

	async function link(profileId: number) {
		linking = null;
		try {
			// He was just seen, so MyMeets can show him right away.
			shareAgain();
			void sharedFolder.sync();
			await neighbours.open(linkTo.linked(profileId));
		} catch (error) {
			console.error(error);
			toast.error(t("added.mymeets.open.failed"));
		}
	}

	async function give() {
		const key = codeKey;
		codeKey = null;
		if (key === null) return;
		try {
			await neighbours.giveCode(key);
		} catch (error) {
			console.error(error);
			toast.error(describeArchiveError(error));
		}
	}
</script>

{#if asks && linking !== null}
	{@const { profileId, name } = linking}
	<section
		data-slot="link-in-mymeets"
		aria-label={name}
		class="fixed inset-x-3 bottom-[calc(var(--safe-area-bottom)+5.5rem)] z-60 mx-auto flex max-w-120 flex-col gap-3 rounded-3xl border border-primary/40 bg-card p-4 shadow-xl"
	>
		<p class="font-semibold">
			{name === ""
				? t("added.mymeets.asked.linkNoName")
				: t("added.mymeets.asked.link", { name })}
		</p>
		<div class="flex gap-2">
			<Button size="lg" class="flex-1" onclick={() => link(profileId)}>
				{t("added.mymeets.asked.linkButton")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				class="flex-1"
				onclick={() => (linking = null)}
			>
				{t("common.actions.cancel")}
			</Button>
		</div>
	</section>
{/if}

<AlertDialog.Root
	bind:open={() => codeKey !== null, (open) => !open && (codeKey = null)}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.mymeets.asked.code")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.mymeets.asked.codeNote")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action onclick={give}>
				{t("added.mymeets.asked.give")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
