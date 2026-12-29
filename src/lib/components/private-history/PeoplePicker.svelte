<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import MinusIcon from "phosphor-svelte/lib/MinusIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { knownProfiles } from "#lib/private-history/known-profiles.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { fold } from "#lib/search/match.ts";
	import PersonPhoto from "./PersonPhoto.svelte";

	const MOST_UNKNOWN = 99;

	let {
		people,
		unknownPeople,
		onChange,
	}: {
		people: string[];
		unknownPeople: number;
		onChange: (part: { people?: string[]; unknownPeople?: number }) => void;
	} = $props();

	let adding = $state(false);
	let query = $state("");
	let busy = $state(false);

	const nameOf = (name: string) => name || t("added.private.with.unnamed");
	const chosen = $derived(
		people.flatMap((id) => privateHistory.personById(id) ?? []),
	);
	/** People of the history first, then from the chats and the grid. */
	const options = $derived.by(() => {
		if (!adding) return [];
		const needle = fold(query.trim());
		const known = privateHistory.people
			.filter(
				(person) =>
					!people.includes(person.id) &&
					[person.name, nameOfPerson(person)].some((name) =>
						fold(name).includes(needle),
					),
			)
			.map((person) => ({
				key: person.id,
				name: nameOfPerson(person),
				photo: person.photo,
				...{ own: person, profileId: person.profileId },
				add: () => Promise.resolve(person.id),
			}));
		const others = knownProfiles(query)
			.filter(
				({ profileId }) => privateHistory.person(profileId) === null,
			)
			.map((profile) => ({
				key: String(profile.profileId),
				name: profile.name ?? "",
				photo: profile.photo,
				...{ own: null, profileId: profile.profileId },
				add: () => privateHistory.addProfile(profile),
			}));
		return [...known, ...others].slice(0, 30);
	});

	async function add(work: () => Promise<string>) {
		if (busy) return;
		busy = true;
		try {
			const id = await work();
			onChange({ people: [...people, id] });
			query = "";
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			busy = false;
		}
	}
</script>

<section aria-label={t("added.private.with.title")} class="flex flex-col gap-2">
	<h3 class="px-1 text-sm font-medium">{t("added.private.with.title")}</h3>
	<div class="flex flex-wrap gap-2">
		{#each chosen as person (person.id)}
			<Button
				variant="secondary"
				class="h-10 max-w-full rounded-full ps-1 pe-3"
				aria-label={t("added.private.with.remove", {
					name: nameOf(nameOfPerson(person)),
				})}
				onclick={() =>
					onChange({
						people: people.filter((id) => id !== person.id),
					})}
			>
				<PersonPhoto
					name={person.name}
					photo={person.photo}
					own={person}
					class="size-8"
				/>
				<span class="truncate" translate="no">
					{nameOf(nameOfPerson(person))}
				</span>
				<XIcon weight="bold" />
			</Button>
		{/each}
		<Button
			variant="outline"
			class="h-10 rounded-full"
			aria-expanded={adding}
			onclick={() => {
				adding = !adding;
				query = "";
			}}
		>
			{#if adding}
				<CheckIcon weight="bold" />
				{t("added.private.with.done")}
			{:else}
				<PlusIcon weight="bold" />
				{t("added.private.with.add")}
			{/if}
		</Button>
	</div>
	{#if adding}
		<div class="flex flex-col gap-1 rounded-2xl border p-2">
			<Input
				bind:value={query}
				aria-label={t("added.private.with.search")}
				placeholder={t("added.private.with.search")}
				autocomplete="off"
				maxlength={100}
			/>
			<ul class="flex max-h-60 flex-col overflow-y-auto">
				{#each options as { key, name, photo, own, profileId, add: work } (key)}
					<li>
						<Button
							variant="ghost"
							class="h-12 w-full justify-start gap-3 px-2"
							disabled={busy}
							onclick={() => add(work)}
						>
							<PersonPhoto
								{name}
								{photo}
								{own}
								{profileId}
								class="size-9"
							/>
							<span class="truncate" translate="no">
								{nameOf(name)}
							</span>
						</Button>
					</li>
				{/each}
			</ul>
			{#if query.trim() !== ""}
				<Button
					variant="ghost"
					class="h-auto min-h-12 w-full justify-start px-2 text-start whitespace-normal"
					disabled={busy}
					onclick={() =>
						add(() => privateHistory.addPerson(query.trim()))}
				>
					<PlusIcon weight="bold" />
					{t("added.private.with.notOnGrindr", {
						name: query.trim(),
					})}
				</Button>
			{/if}
			<div class="flex items-center justify-between gap-2 px-2 text-sm">
				<span>{t("added.private.with.unknown")}</span>
				<span class="flex items-center gap-1">
					<Button
						variant="ghost"
						size="icon-lg"
						aria-label={t("added.private.with.fewer")}
						disabled={unknownPeople === 0}
						onclick={() =>
							onChange({ unknownPeople: unknownPeople - 1 })}
					>
						<MinusIcon weight="bold" />
					</Button>
					<span class="min-w-6 text-center" aria-live="polite">
						{formatInteger(unknownPeople)}
					</span>
					<Button
						variant="ghost"
						size="icon-lg"
						aria-label={t("added.private.with.more")}
						disabled={unknownPeople >= MOST_UNKNOWN}
						onclick={() =>
							onChange({ unknownPeople: unknownPeople + 1 })}
					>
						<PlusIcon weight="bold" />
					</Button>
				</span>
			</div>
		</div>
	{/if}
</section>
