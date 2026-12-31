<script lang="ts">
	import type { Snippet } from "svelte";

	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { beside } from "#lib/meets/beside.svelte.ts";
	import type { Person } from "#lib/private-history/model.ts";
	import { getNow } from "#lib/util/now.ts";

	/** One person in a list of the Meets tab. */
	let {
		person,
		face,
		href,
		onlineUntil = null,
		lines,
		badge,
		end,
		corner,
	}: {
		person: Person | null;
		face: { name: string; photo: string | null };
		href: string;
		onlineUntil?: number | null;
		/** What is known, the most important first. */
		lines: readonly string[];
		badge?: Snippet;
		end?: Snippet;
		/** On his photo, where he is not online. */
		corner?: Snippet;
	} = $props();

	const isBeside = $derived(beside.takes({ href, id: person?.id }));
	const isShown = $derived(isBeside && beside.shown === person?.id);
	const online = $derived((onlineUntil ?? 0) > getNow());
</script>

<div
	class={[
		"flex items-center gap-3",
		{
			"-mx-2 rounded-3xl px-2 pe-3": isBeside,
			"bg-primary/15": isShown,
		},
	]}
	data-slot="meets-person"
>
	<a
		{href}
		aria-current={isShown ? "true" : undefined}
		onclick={(event) => {
			if (!isBeside || person === null) return;
			event.preventDefault();
			beside.chosen = person.id;
		}}
		class="flex min-w-0 flex-1 items-center gap-3 py-1.5"
	>
		<span class="relative shrink-0">
			<PersonPhoto {...face} own={person} class="size-14" />
			{#if online}
				<span
					class="absolute end-0.5 bottom-0.5 size-3 rounded-full border-2 border-background bg-green-500"
				>
					<span class="sr-only">{t("added.meets.online")}</span>
				</span>
			{:else}
				{@render corner?.()}
			{/if}
		</span>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="flex items-center gap-1.5 font-semibold">
				<span class="truncate" translate="no">
					{face.name || t("added.private.with.unnamed")}
				</span>
				{@render badge?.()}
			</span>
			{#each lines.filter((line) => line !== "") as line, index (index)}
				<span
					class={[
						"truncate text-sm",
						index > 0 && "text-muted-foreground",
					]}
				>
					{line}
				</span>
			{/each}
		</span>
	</a>
	{@render end?.()}
</div>
