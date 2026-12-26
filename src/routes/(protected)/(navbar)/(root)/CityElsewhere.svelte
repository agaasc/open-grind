<script lang="ts">
	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import { cities } from "#lib/cities/cities.svelte.ts";
	import { usedCities } from "#lib/cities/model.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import GridProfileMiniCard from "./GridProfileMiniCard.svelte";

	/** Those who live in the city and that the grid does not have. */
	let { choice, near }: { choice: string; near: ReadonlySet<number> } =
		$props();

	const people = $derived.by(() => {
		const living =
			usedCities(cities()).find(({ key }) => key === choice)?.people ??
			[];
		const chats = new Map(
			(chatCache()?.chats ?? []).map((chat) => [chat.profileId, chat]),
		);
		return living
			.filter((id) => !near.has(id))
			.map((id) => {
				const given = cities()[id];
				const chat = chats.get(id);
				return {
					id,
					name: chat?.name || (given?.name ?? null),
					photo: chat?.photo ?? given?.photo ?? null,
				};
			});
	});
</script>

{#if people.length > 0}
	<section class="flex flex-col gap-2 pt-4" data-slot="city-elsewhere">
		<h2 class="font-semibold">
			{t("added.city.elsewhere", { total: formatInteger(people.length) })}
		</h2>
		<p class="text-sm text-muted-foreground">
			{t("added.city.elsewhereNote")}
		</p>
		<div class="photo-grid">
			{#each people as { id, name, photo } (id)}
				<GridProfileMiniCard
					{id}
					displayName={name}
					medias={photo === null ? [] : [{ mediaHash: photo }]}
				/>
			{/each}
		</div>
	</section>
{/if}
