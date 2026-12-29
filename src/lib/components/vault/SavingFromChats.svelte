<script lang="ts">
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { chatSaver } from "#lib/vault/save-from-chats.svelte.ts";

	let { class: className }: { class?: import("svelte/elements").ClassValue } =
		$props();

	const title = $derived(t("added.vault.fromChats.saving"));
	let stopping = $state(false);
	$effect(() => {
		if (!chatSaver.running) stopping = false;
	});
</script>

<!-- How far it is, where the vault is open and above the bar elsewhere. -->
{#if chatSaver.running && chatSaver.at > 0}
	<div
		data-slot="saving-from-chats"
		class={[
			"flex flex-col gap-2.5 rounded-2xl border border-primary/40 bg-card px-4 py-3.5",
			className,
		]}
	>
		<div class="flex items-center gap-3">
			<VaultIcon weight="bold" class="size-6 shrink-0 text-primary" />
			<span class="flex min-w-0 flex-1 flex-col" role="status">
				<span class="truncate font-semibold">{title}</span>
				<span class="text-sm text-muted-foreground">
					{t("added.vault.fromChats.running", {
						at: formatInteger(chatSaver.at),
						total: formatInteger(chatSaver.total),
						saved: formatInteger(chatSaver.saved),
					})}
				</span>
			</span>
			<Button
				variant="secondary"
				disabled={stopping}
				onclick={() => {
					stopping = true;
					chatSaver.stop();
				}}
			>
				{t("added.vault.fromChats.stop")}
			</Button>
		</div>
		<Progress
			value={chatSaver.at - 1}
			max={chatSaver.total}
			aria-label={title}
		/>
	</div>
{/if}
