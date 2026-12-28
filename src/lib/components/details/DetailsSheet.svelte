<script lang="ts">
	import ArrowLeftIcon from "phosphor-svelte/lib/ArrowLeftIcon";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import ChatCircleIcon from "phosphor-svelte/lib/ChatCircleIcon";
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { getGenders } from "#lib/api/users/genders.ts";
	import { getPronouns } from "#lib/api/users/pronouns.ts";
	import { getTags } from "#lib/api/users/tags.ts";
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import TastesSheet from "#lib/components/private-history/TastesSheet.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import {
		giveDetails,
		givenTo,
		nameFor,
		nameFromChat,
	} from "#lib/details/details.svelte.ts";
	import {
		type Choice,
		type DetailField,
		detailGroups,
		type DetailValue,
		type FetchedList,
		onGrindr,
	} from "#lib/details/fields.ts";
	import type { DetailChanges } from "#lib/details/model.ts";
	import { formatDate, formatInteger, formatList } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { primaryGenderRank } from "#lib/model/users/genders.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { tagTextByKey } from "#lib/model/users/tags.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";
	import { formatHeight, formatWeightGrams } from "#lib/util/units.ts";
	import DetailEditor from "./DetailEditor.svelte";
	import NameSheet from "./NameSheet.svelte";
	import PictureSheet from "./PictureSheet.svelte";

	let {
		open = $bindable(),
		profile,
		ourProfileId,
		note,
		quote = null,
	}: {
		open: boolean;
		/** As Grindr has him. */
		profile: Profile;
		ourProfileId: number;
		note: string | null;
		/** What he wrote about it. */
		quote?: string | null;
	} = $props();

	let editing = $state.raw<DetailField | null>(null);
	let naming = $state(false);
	let picturing = $state(false);
	let tasting = $state(false);
	let busy = $state(false);
	let lists = $state.raw<Record<FetchedList, Choice[]>>({
		...{ genders: [], pronouns: [], tags: [] },
	});

	const { profileId } = $derived(profile);
	const given = $derived(givenTo(profileId));
	const name = $derived(nameFor(profileId, profile.displayName));
	const units = $derived(preferencesSnapshot().units);
	const tastes = $derived(
		privateHistory.open && privateHistory.settings.showOnProfiles
			? (privateHistory.person(profileId)?.tastes ?? {})
			: null,
	);
	const written = $derived(
		naming ? nameFromChat({ profileId, ourProfileId }) : null,
	);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			editing = null;
			void load();
		});
	});

	/** Without them the rest can still be set. */
	async function load() {
		const [genders, pronouns, tags] = await Promise.all([
			getGenders().catch(() => []),
			getPronouns().catch(() => []),
			getTags().catch(() => []),
		]);
		lists = {
			genders: genders
				.filter(({ displayGroup }) => (displayGroup ?? 0) > 0)
				.sort(
					(a, b) =>
						primaryGenderRank(a.genderId) -
							primaryGenderRank(b.genderId) ||
						(a.sortProfile ?? Infinity) -
							(b.sortProfile ?? Infinity),
				)
				.map(({ genderId, gender }) => ({
					...{ value: genderId, label: gender },
				})),
			pronouns: pronouns.map(({ pronounId, pronoun }) => ({
				...{ value: pronounId, label: pronoun },
			})),
			tags: [...tagTextByKey(tags)]
				.map(([value, label]) => ({ value, label }))
				.sort((a, b) => a.label.localeCompare(b.label)),
		};
	}

	const choicesOf = (field: DetailField): Choice[] =>
		"options" in field
			? typeof field.options === "string"
				? lists[field.options]
				: field.options
			: [];

	function show(field: DetailField, value: DetailValue): string | null {
		if (value === null) return null;
		if (Array.isArray(value)) {
			const choices = choicesOf(field);
			const labels = value.map(
				(one) =>
					choices.find((choice) => choice.value === one)?.label ??
					String(one),
			);
			return formatList(labels);
		}
		if (typeof value === "string") return value;
		switch (field.kind) {
			case "one":
				return (
					choicesOf(field).find((choice) => choice.value === value)
						?.label ?? null
				);
			case "height":
				return formatHeight(value, units);
			case "weight":
				return formatWeightGrams(value, units);
			case "date":
				return formatDate({ date: value, preset: "monthYear" });
			default:
				return formatInteger(value);
		}
	}

	function save({ key }: DetailField, value: DetailValue): Promise<boolean> {
		// What he says himself needs no word of ours.
		const same = deepEqual(value, onGrindr(profile, key));
		return give({ [key]: same ? null : value });
	}

	async function give(changes: DetailChanges): Promise<boolean> {
		if (busy) return false;
		busy = true;
		const owner = {
			profileId,
			name: profile.displayName,
			photo: profile.medias[0]?.mediaHash ?? null,
		};
		try {
			await giveDetails(owner, changes);
			editing = null;
			return true;
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.details.saveFailed"), error });
			return false;
		} finally {
			busy = false;
		}
	}

	function choose(field: DetailField) {
		if (field.kind !== "name") {
			editing = field;
			return;
		}
		open = false;
		naming = true;
	}
</script>

{#snippet row({
	label,
	value,
	ours,
	behind,
	onclick,
}: {
	label: string;
	value: string | null;
	ours: boolean;
	behind: string | null;
	onclick: () => void;
})}
	<button
		type="button"
		{onclick}
		class="flex min-h-13 w-full items-center gap-3 border-b py-2 text-start last:border-b-0"
	>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span>{label}</span>
			{#if behind !== null}
				<span class="truncate text-sm text-muted-foreground">
					{t("added.details.onGrindr", { value: behind })}
				</span>
			{/if}
		</span>
		<span
			class={[
				"max-w-1/2 truncate text-end",
				{
					"font-semibold text-primary": ours,
					"text-muted-foreground": value === null,
				},
			]}
			data-slot={ours ? "own-detail" : undefined}
		>
			{value ?? t("settings.profile.notSet")}
		</span>
		<CaretRightIcon class="size-4 shrink-0 text-muted-foreground" />
	</button>
{/snippet}

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex h-[88dvh] max-h-[88dvh] flex-col"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header>
				<div class="relative">
					{#if editing !== null}
						<Button
							variant="ghost"
							size="icon-lg"
							class="absolute start-0 top-1/2 z-10 -translate-y-1/2"
							aria-label={t("added.phones.back")}
							onclick={() => (editing = null)}
						>
							<ArrowLeftIcon class="size-5.5" />
						</Button>
					{/if}
					<ResponsiveDialog.Title class="px-12 text-center">
						{editing !== null
							? t(editing.label)
							: name
								? t("added.details.of", { name })
								: t("added.details.title")}
					</ResponsiveDialog.Title>
				</div>
			</ResponsiveDialog.Header>
			{#if quote !== null}
				<p
					class="mx-4 mt-1 flex shrink-0 items-start gap-2 rounded-2xl bg-secondary/40 px-4 py-2.5"
					data-slot="detail-quote"
				>
					<ChatCircleIcon
						class="mt-0.5 size-5 shrink-0 text-primary"
					/>
					<span class="line-clamp-3 wrap-anywhere" translate="no">
						{quote}
					</span>
				</p>
			{/if}
			{#if editing !== null}
				{@const field = editing}
				{#key field.key}
					<DetailEditor
						{field}
						choices={choicesOf(field)}
						value={given[field.key] ?? onGrindr(profile, field.key)}
						ours={given[field.key] !== undefined}
						behind={show(field, onGrindr(profile, field.key))}
						{busy}
						onsave={(value) => void save(field, value)}
					/>
				{/key}
			{:else}
				<ResponsiveDialog.Body
					class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-2"
					drawerClass="px-4"
					data-autofocus
				>
					<p class="px-1 text-sm text-muted-foreground">
						{t("added.details.note")}
					</p>
					<button
						type="button"
						data-slot="picture-row"
						onclick={() => {
							open = false;
							picturing = true;
						}}
						class="flex items-center gap-3.5 rounded-3xl bg-secondary/40 px-4 py-3 text-start"
					>
						<UserAvatar
							mediaHash={profile.medias[0]?.mediaHash ?? null}
							{profileId}
							class="size-16 shrink-0 overflow-hidden rounded-full"
						/>
						<span class="flex min-w-0 flex-1 flex-col gap-0.5">
							<span class="font-medium">
								{t("added.details.picture.one")}
							</span>
							<span
								class={[
									"text-sm",
									given.picture === undefined
										? "text-muted-foreground"
										: "font-semibold text-primary",
								]}
							>
								{given.picture === undefined
									? t("added.details.picture.fromGrindr")
									: t("added.details.picture.yourChoice")}
							</span>
						</span>
						<CaretRightIcon
							class="size-4 shrink-0 text-muted-foreground"
						/>
					</button>
					{#each detailGroups as { title, fields } (title)}
						<section class="flex flex-col gap-1.5">
							<h3
								class="px-1 text-sm font-semibold text-muted-foreground"
							>
								{t(title)}
							</h3>
							<div class="rounded-3xl bg-secondary/40 px-4">
								{#each fields as field (field.key)}
									{@const own = given[field.key]}
									{@const theirs = onGrindr(
										profile,
										field.key,
									)}
									{@render row({
										label: t(field.label),
										value: show(field, own ?? theirs),
										ours: own !== undefined,
										behind:
											own === undefined
												? null
												: show(field, theirs),
										onclick: () => choose(field),
									})}
								{/each}
							</div>
						</section>
						{#if tastes !== null && title === "settings.profile.sections.about"}
							<div
								class="-mt-2 rounded-3xl bg-secondary/40 px-4"
								data-slot="tastes-rows"
							>
								{#each ["likes", "dislikes"] as const as taste (taste)}
									{@const tags = Object.keys(tastes).filter(
										(tag) => tastes[tag] === taste,
									)}
									{@render row({
										label: t(
											`added.private.taste.${taste}`,
										),
										value:
											tags.length === 0
												? null
												: formatList(tags),
										ours: tags.length > 0,
										behind: null,
										onclick: () => {
											open = false;
											tasting = true;
										},
									})}
								{/each}
							</div>
						{/if}
					{/each}
				</ResponsiveDialog.Body>
				<ResponsiveDialog.Footer>
					<Button onclick={() => (open = false)}>
						{t("added.private.with.done")}
					</Button>
				</ResponsiveDialog.Footer>
			{/if}
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>

<NameSheet
	bind:open={
		() => naming,
		(now) => {
			if (naming && !now) open = true;
			naming = now;
		}
	}
	onGrindr={profile.displayName}
	current={given.displayName ?? null}
	note={note ?? ""}
	about={profile.aboutMe}
	{written}
	onsave={async (wanted) => {
		const field = detailGroups[0]?.fields[0];
		return field !== undefined && (await save(field, wanted));
	}}
/>

<PictureSheet
	bind:open={
		() => picturing,
		(now) => {
			if (picturing && !now) open = true;
			picturing = now;
		}
	}
	{profileId}
	{ourProfileId}
	{name}
	onGrindr={profile.medias[0]?.mediaHash ?? null}
	current={given.picture ?? null}
	onsave={(picture) => give({ picture })}
/>

{#if tastes !== null}
	<TastesSheet
		bind:open={
			() => tasting,
			(now) => {
				if (tasting && !now) open = true;
				tasting = now;
			}
		}
		name={name ?? ""}
		{tastes}
		onChange={(changed) =>
			void privateHistory
				.setTastes({
					profile: {
						profileId,
						name: profile.displayName,
						photo: profile.medias[0]?.mediaHash ?? null,
					},
					tastes: changed,
				})
				.catch((error: unknown) => {
					console.error(error);
					toast.error(t("added.private.errors.saveFailed"));
				})}
	/>
{/if}
