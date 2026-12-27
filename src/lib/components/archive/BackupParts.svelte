<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";

	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import { choosePart } from "#lib/archive/choose-part.ts";
	import {
		type BackupPart,
		backupParts,
		chosenParts,
	} from "#lib/archive/parts.ts";
	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		sizes,
		disabled,
	}: { sizes: Record<BackupPart, number> | null; disabled: boolean } =
		$props();

	const chosen = $derived(chosenParts(preferencesSnapshot().backupLeavesOut));
	/** What is empty has nothing to choose. */
	const parts = $derived(
		backupParts.filter(
			(part) =>
				part === "settings" || part === "numbers" || sizes?.[part],
		),
	);
</script>

<div
	role="group"
	aria-label={t("added.archive.parts.title")}
	class="flex flex-col"
	data-slot="backup-parts"
>
	<h3 class="pb-1 text-sm text-muted-foreground">
		{t("added.archive.parts.title")}
	</h3>
	{#each parts as part (part)}
		{@const included = chosen.has(part)}
		<button
			type="button"
			aria-pressed={included}
			disabled={disabled ||
				(part === "chatMedia" && !chosen.has("chats"))}
			onclick={() => void choosePart({ part, chosen: !included })}
			class="flex min-h-14 w-full items-center gap-3 border-b py-2 text-start last:border-b-0 disabled:opacity-50"
		>
			<span class="min-w-0 flex-1 font-medium">
				{t(`added.archive.parts.${part}`)}
			</span>
			{#if sizes !== null}
				<span class="shrink-0 text-sm text-muted-foreground">
					{describeCacheSize(sizes[part])}
				</span>
			{/if}
			<span
				aria-hidden="true"
				class={[
					"grid size-6.5 shrink-0 place-items-center rounded-full",
					included
						? "bg-primary text-primary-foreground"
						: "border-2 border-muted-foreground/60",
				]}
			>
				{#if included}<CheckIcon weight="bold" class="size-4" />{/if}
			</span>
		</button>
	{/each}
</div>
