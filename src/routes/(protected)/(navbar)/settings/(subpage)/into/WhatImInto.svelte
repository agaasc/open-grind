<script lang="ts">
	import MinusIcon from "phosphor-svelte/lib/MinusIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import { toast } from "svelte-sonner";

	import { signedInProfileId } from "#lib/api/current-session.ts";
	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { isTagKeyOfferedNow } from "#lib/api/feature-flags-state.svelte.ts";
	import { getProfile } from "#lib/api/users/profiles.ts";
	import { getTags } from "#lib/api/users/tags.ts";
	import {
		loadTags,
		tagNames,
	} from "#lib/chat-details/chat-details.svelte.ts";
	import NameListEditor from "#lib/components/private-history/NameListEditor.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		COMES,
		DISTANCE,
		healthWishes,
		HOSTS,
		positions,
		wishesFromOwn,
		wishOfHealth,
		wishOfPosition,
	} from "#lib/meets/match.ts";
	import { wishName } from "#lib/meets/match.svelte.ts";
	import { tagCatalog } from "#lib/model/browse/grid/filters.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import type { PrivateSettings } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import {
		BAREBACK,
		CONDOMS,
		DONT_CARE,
		meaningOf,
		wishOfTag,
	} from "#lib/private-history/words.ts";
	import { fold } from "#lib/search/match.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";
	import WishSlider from "./WishSlider.svelte";

	const DISTANCES = [1, 2, 3, 5, 10, 15, 20, 30, 50, 100, 200];

	const settings = $derived(privateHistory.settings);

	let catalog = $state.raw<ReturnType<typeof tagCatalog> | null>(null);
	getTags()
		.then(
			(languages) =>
				(catalog = tagCatalog({
					languages,
					isOffered: isTagKeyOfferedNow,
				})),
		)
		.catch((error: unknown) => console.error("Failed to load tags", error));
	void loadTags();

	/** His own tags that Grindr has as well, by another key. */
	const samed = $derived.by(() => {
		const texts = tagNames();
		const offered = new Set(
			(catalog?.categories ?? []).flatMap(({ tags }) =>
				tags.map(({ key }) => wishOfTag(key)),
			),
		);
		return new Map(
			settings.tastes.flatMap((tag): [string, string][] => {
				const own = wishOfTag(tag);
				const theirs = meaningOf(tag, texts);
				return own !== theirs && offered.has(theirs)
					? [[own, theirs]]
					: [];
			}),
		);
	});
	const ownKeysOf = (key: string) =>
		[...samed].flatMap(([own, theirs]) => (theirs === key ? [own] : []));
	const levelOf = (key: string) =>
		[key, ...ownKeysOf(key)]
			.map((one) => settings.wishes[one])
			.find((level) => level !== undefined) ?? DONT_CARE;

	type Item = { key: string; name: string };
	type Group = { title: string; items: Item[] };
	let query = $state("");
	const groups = $derived.by<Group[]>(() => {
		const named = (key: string): Item => ({ key, name: wishName(key) });
		const used = new Set([BAREBACK, CONDOMS]);
		// What two tags mean alike gets only one slider.
		const once = (items: Item[]) =>
			items.filter(({ key }) => {
				if (used.has(key)) return false;
				used.add(key);
				return true;
			});
		const tags = (catalog?.categories ?? []).map(({ text, tags }) => ({
			title: text,
			items: once(
				tags.map((tag) => ({
					key: wishOfTag(tag.key),
					name: tag.text,
				})),
			),
		}));
		return [
			{
				title: t("added.meets.into.group.position"),
				items: positions.map(wishOfPosition).map(named),
			},
			{
				title: t("added.meets.into.group.safe"),
				items: [BAREBACK, CONDOMS].map(named),
			},
			{
				title: t("added.meets.into.group.practical"),
				items: [HOSTS, COMES, DISTANCE].map(named),
			},
			...tags,
			{
				title: t("added.meets.into.group.own"),
				items: once(
					settings.tastes
						.filter((tag) => !samed.has(wishOfTag(tag)))
						.map((tag) => ({ key: wishOfTag(tag), name: tag })),
				),
			},
			{
				title: t("added.meets.into.group.health"),
				items: healthWishes.map(wishOfHealth).map(named),
			},
		];
	});
	const shown = $derived(
		groups
			.map(({ title, items }) => ({
				title,
				items: items.filter(({ name }) =>
					fold(name).includes(fold(query.trim())),
				),
			}))
			.filter(({ items }) => items.length > 0),
	);

	const update = (change: Partial<PrivateSettings>) =>
		void privateHistory.updateSettings(change).catch((error: unknown) => {
			console.error(error);
			toast.error(describePrivateError(error));
		});

	let filling = $state(false);
	async function fill() {
		filling = true;
		try {
			const own = await signedInProfileId();
			if (own === null) return;
			const wishes = wishesFromOwn(
				await getProfile(own),
				settings.wishes,
			);
			if (deepEqual(wishes, settings.wishes)) {
				toast(t("added.meets.into.nothing"));
				return;
			}
			await privateHistory.updateSettings({ wishes });
			toast.success(t("added.meets.into.filled"));
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: t("added.private.errors.failed"),
				error,
			});
		} finally {
			filling = false;
		}
	}

	function go(by: number) {
		const at = DISTANCES.findLastIndex((km) => km <= settings.wishKm);
		const km = DISTANCES[Math.max(at, 0) + by];
		if (km !== undefined) update({ wishKm: km });
	}
</script>

<Button variant="secondary" size="lg" aria-busy={filling} onclick={fill}>
	{t("added.meets.into.fill")}
</Button>
<Input
	type="search"
	bind:value={query}
	aria-label={t("common.tags.searchPlaceholder")}
	placeholder={t("common.tags.searchPlaceholder")}
	autocomplete="off"
/>
{#each shown as { title, items } (title)}
	<section
		class="flex flex-col gap-2 rounded-3xl bg-card p-4"
		aria-label={title}
	>
		<h2 class="text-sm text-muted-foreground">{title}</h2>
		{#each items as { key, name } (key)}
			<WishSlider
				{name}
				level={levelOf(key)}
				onChange={(level) =>
					update({
						wishes: {
							...settings.wishes,
							...Object.fromEntries(
								[key, ...ownKeysOf(key)].map((one) => [
									one,
									level,
								]),
							),
						},
					})}
			/>
			{#if key === DISTANCE}
				<div class="flex gap-2">
					<Button
						variant="secondary"
						class="flex-1"
						disabled={settings.wishKm <= DISTANCES[0]!}
						onclick={() => go(-1)}
					>
						<MinusIcon weight="bold" />
						{t("added.meets.into.nearer")}
					</Button>
					<Button
						variant="secondary"
						class="flex-1"
						disabled={settings.wishKm >= DISTANCES.at(-1)!}
						onclick={() => go(1)}
					>
						<PlusIcon weight="bold" />
						{t("added.meets.into.farther")}
					</Button>
				</div>
			{/if}
		{/each}
	</section>
{/each}
{#if query.trim() === ""}
	<section class="flex flex-col gap-3 rounded-3xl bg-card p-4">
		<h2 class="text-sm text-muted-foreground">
			{t("added.meets.into.edit")}
		</h2>
		<NameListEditor
			names={settings.tastes}
			placeholder={t("added.private.settings.addTag")}
			onChange={(tastes) => update({ tastes })}
		/>
	</section>
{/if}
