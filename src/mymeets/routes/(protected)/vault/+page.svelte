<script lang="ts">
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";

	import AddPictures from "#lib/components/private-history/AddPictures.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import ShowPhotos from "#lib/components/vault/ShowPhotos.svelte";
	import VaultTile from "#lib/components/vault/VaultTile.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		allPictures,
		type Picture,
		pictureUrl,
	} from "#lib/mymeets/album.svelte.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { vaultGroupName } from "#lib/vault/describe.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";
	import { goto } from "$app/navigation";
	import TabScreen from "#mymeets/TabScreen.svelte";
	import { wide } from "#mymeets/wide.ts";
	import { vaultTab } from "#mymeets/vault-tab.svelte.ts";

	const PAGE = 90;
	/** One full row on a wide screen, two on a phone. */
	const few = $derived(wide.current ? 8 : 6);

	let adding = $state(false);
	let most = $state(PAGE);

	type Group = {
		id: string;
		name: string;
		href: string | null;
		pictures: Picture[];
	};

	/** Under everyone he shows with, and the rest under where it came from. */
	const groups = $derived.by((): Group[] => {
		const byPerson = new Map<string, Picture[]>();
		const others = new Map<string, Picture[]>();
		const groupOf = new Map(
			vault.items.map(({ id, group }) => [id, group]),
		);
		for (const picture of allPictures()) {
			const people = picture.with.filter(
				(id) => privateHistory.personById(id) !== null,
			);
			for (const id of people)
				byPerson.set(id, [...(byPerson.get(id) ?? []), picture]);
			if (people.length > 0) continue;
			const group = groupOf.get(picture.id)?.id ?? "";
			others.set(group, [...(others.get(group) ?? []), picture]);
		}
		return [
			...[...byPerson].map(([id, pictures]) => ({
				...{ id, pictures, href: `/settings/history/${id}` },
				name:
					nameOfPerson(privateHistory.personById(id)) ||
					t("added.private.with.unnamed"),
			})),
			...[...others].map(([id, pictures]) => {
				const group = groupOf.get(pictures[0]!.id);
				return {
					...{ id: `group:${id}`, pictures, href: null },
					name:
						group === undefined
							? t("added.mymeets.photo.noOne")
							: vaultGroupName(group),
				};
			}),
		];
	});
	let opened = $state<ReadonlySet<string>>(new Set());
</script>

{#snippet tiles(pictures: readonly Picture[])}
	<ul
		class={[
			"grid shrink-0 gap-1.5",
			wide.current ? "grid-cols-8" : "grid-cols-3 md:grid-cols-6",
		]}
	>
		{#each pictures as picture, index (picture.id)}
			<li>
				<VaultTile
					src={pictureUrl(picture, picture.type === "photo")}
					video={picture.type === "video"}
					label={t(
						picture.type === "video"
							? "added.vault.video"
							: "added.vault.photo",
						{ number: formatInteger(index + 1) },
					)}
					onclick={() => void goto(`/settings/picture/${picture.id}`)}
				/>
			</li>
		{/each}
	</ul>
{/snippet}

<TabScreen title={t("added.mymeets.tabs.vault")}>
	{#snippet header()}
		<div
			role="group"
			aria-label={t("added.vault.filter")}
			class="flex flex-1 gap-1.5"
		>
			{#each ["people", "all"] as const as part (part)}
				<button
					type="button"
					aria-pressed={vaultTab.part === part}
					onclick={() => (vaultTab.part = part)}
					class="min-h-10 rounded-full bg-secondary px-4 text-sm font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground"
				>
					{t(`added.mymeets.photo.${part}`)}
				</button>
			{/each}
		</div>
		{#if allPictures().length > 0}<ShowPhotos />{/if}
		<Button
			variant="ghost"
			size="icon-lg"
			aria-label={t("added.mymeets.photo.add")}
			onclick={() => (adding = true)}
		>
			<PlusIcon weight="bold" class="size-5.5" />
		</Button>
	{/snippet}
	{#if allPictures().length === 0}
		<p class="py-10 text-center" role="status">
			{t("added.vault.empty")}
		</p>
	{:else if vaultTab.part === "all"}
		{@render tiles(allPictures().slice(0, most))}
		{#if allPictures().length > most}
			<Button variant="ghost" onclick={() => (most += PAGE)}>
				{t("added.oldChats.more")}
			</Button>
		{/if}
	{:else}
		{#each groups as { id, name, href, pictures } (id)}
			<section
				class="flex shrink-0 flex-col gap-2"
				data-slot="vault-group"
			>
				<div class="flex items-center justify-between px-1">
					<h2 class="min-w-0 truncate font-semibold" translate="no">
						{#if href === null}{name}{:else}<a {href}>{name}</a
							>{/if}
					</h2>
					<span class="text-sm text-muted-foreground">
						{formatInteger(pictures.length)}
					</span>
				</div>
				{@render tiles(
					opened.has(id) ? pictures : pictures.slice(0, few),
				)}
				{#if pictures.length > few && !opened.has(id)}
					<Button
						variant="ghost"
						onclick={() => (opened = new Set([...opened, id]))}
					>
						{t("added.oldChats.more")}
					</Button>
				{/if}
			</section>
		{/each}
	{/if}
</TabScreen>
<AddPictures bind:open={adding} />
