<script lang="ts">
	import PencilSimpleIcon from "phosphor-svelte/lib/PencilSimpleIcon";

	import { t } from "#lib/i18n/index.ts";

	let {
		displayName,
		age,
		onedit,
	}: {
		displayName: string | null;
		age: number | null | undefined;
		/** Only for a name that we gave ourselves. */
		onedit?: () => void;
	} = $props();
</script>

<h1 class="text-2xl wrap-break-word">
	{#if displayName !== null}
		<span class="font-semibold" translate="no">
			{displayName}
		</span>{:else}<span
			class="font-normal tracking-tight text-muted-foreground italic"
		>
			{t("common.someone")}
		</span>{/if}{#if age === undefined}, <span
			data-slot="skeleton"
			class="inline-block h-5 w-[2ch] animate-pulse rounded-2xl bg-muted align-middle"
		></span>{:else if age !== null}, {age}
	{/if}{#if onedit}
		<button
			type="button"
			data-slot="edit-name"
			aria-label={t("added.names.a11y.edit")}
			onclick={onedit}
			class="-my-2 inline-grid size-11 place-items-center align-middle text-primary"
		>
			<PencilSimpleIcon class="size-5" />
		</button>
	{/if}
</h1>
