<script lang="ts">
	import StarIcon from "phosphor-svelte/lib/StarIcon";

	import { getTags } from "#lib/api/users/tags.ts";
	import { Badge } from "#lib/components/ui/badge/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { tagTextByKey } from "#lib/model/users/tags.ts";
	import { meaningOf, onceEach } from "#lib/private-history/words.ts";

	let {
		tags,
		more = [],
		isStarred = () => false,
	}: {
		tags: string[] | null;
		/** What we know that he likes. */
		more?: string[];
		/** Whether we are into it as well. */
		isStarred?: (tag: string) => boolean;
	} = $props();

	let textByKey = $state.raw(new Map<string, string>());
	$effect(() => {
		let superseded = false;
		getTags()
			.then((languages) => {
				if (!superseded) textByKey = tagTextByKey(languages);
			})
			.catch((error: unknown) =>
				console.error("Failed to load tags", error),
			);
		return () => (superseded = true);
	});
	/** What he says himself stays as it is. */
	const all = $derived.by(() => {
		const own = [...new Set(tags ?? [])];
		const said = new Set(own.map((tag) => meaningOf(tag, textByKey)));
		return [
			...own,
			...onceEach(more, textByKey).filter(
				(tag) => !said.has(meaningOf(tag, textByKey)),
			),
		];
	});
</script>

{#if all.length > 0}
	<div class="mt-4 flex flex-wrap items-center gap-1">
		{#each all as tag (tag)}
			<Badge variant="secondary" class="font-normal">
				{textByKey.get(tag) ?? tag}
				{#if isStarred(tag)}
					<StarIcon
						weight="fill"
						class="text-primary"
						aria-label={t("added.private.taste.mine")}
					/>
				{/if}
			</Badge>
		{/each}
	</div>
{/if}
