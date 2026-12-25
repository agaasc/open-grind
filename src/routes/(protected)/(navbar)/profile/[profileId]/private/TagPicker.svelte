<script lang="ts">
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import * as Tabs from "#lib/components/ui/tabs/index.ts";
	import { formatInteger, formatList } from "#lib/i18n/format.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import {
		type Doer,
		doers,
		type Meeting,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let { did = $bindable() }: { did: Meeting["did"] } = $props();

	const NAMES = {
		me: "added.private.did.me",
		him: "added.private.did.him",
		both: "added.private.did.both",
	} as const satisfies Record<Doer, PlainMessageKey>;

	let doer = $state<Doer>("me");

	/** Keeps tags on offer that were removed from the settings since. */
	const groups = $derived.by(() => {
		const known = privateHistory.settings.tagGroups;
		const listed = new Set(known.flatMap(({ tags }) => tags));
		const unlisted = doers
			.flatMap((who) => did[who])
			.filter((tag, index, all) => all.indexOf(tag) === index)
			.filter((tag) => !listed.has(tag));
		return unlisted.length === 0
			? known
			: [...known, { name: "…", tags: unlisted }];
	});

	function toggle(tag: string) {
		const tags = did[doer];
		did = {
			...did,
			[doer]: tags.includes(tag)
				? tags.filter((other) => other !== tag)
				: [...tags, tag],
		};
	}
</script>

<Tabs.Root bind:value={doer}>
	<Tabs.List class="w-full">
		{#each doers as who (who)}
			<Tabs.Trigger value={who} class="flex-1">
				{t(NAMES[who])}
				{#if did[who].length > 0}
					<span class="tabular-nums opacity-70">
						{formatInteger(did[who].length)}
					</span>
				{/if}
			</Tabs.Trigger>
		{/each}
	</Tabs.List>
</Tabs.Root>
<dl class="flex flex-col gap-1 rounded-2xl bg-muted p-3 text-sm">
	{#each doers as who (who)}
		<div class="flex gap-3">
			<dt class="w-18 shrink-0 text-muted-foreground">{t(NAMES[who])}</dt>
			<dd>
				{#if did[who].length > 0}
					{formatList(did[who])}
				{:else}
					<span class="text-muted-foreground">
						{t("added.private.did.nothing")}
					</span>
				{/if}
			</dd>
		</div>
	{/each}
</dl>
{#each groups as { name, tags } (name)}
	<section class="flex flex-col gap-2">
		<h3 class="text-sm text-muted-foreground" translate="no">{name}</h3>
		<ChoiceChips
			label={name}
			options={tags.map((tag) => ({ value: tag, name: tag }))}
			selected={did[doer]}
			onToggle={toggle}
		/>
	</section>
{/each}
