<script lang="ts">
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { linkTo, neighbours } from "#lib/mymeets/neighbours.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { readProfileId } from "#lib/private-history/profile-by-id.ts";
	import type { SavedProfile } from "#lib/saved-profiles/model.ts";
	import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import { fold } from "#lib/search/match.ts";
	import { goBack } from "#lib/util/history.ts";
	import { linkingTo } from "#mymeets/links.svelte.ts";

	const { params }: { params: { personId: string } } = $props();

	const PAGE = 40;

	let kind = $state<"favorites" | "saved">("favorites");
	let query = $state("");
	let most = $state(PAGE);

	const person = $derived(privateHistory.personById(params.personId));
	$effect(() => {
		const { personId } = params;
		untrack(() => (linkingTo.personId = personId));
	});

	const profileId = $derived(readProfileId(query));
	const found = $derived.by((): SavedProfile[] => {
		if (profileId !== null) {
			const one = savedProfiles.of(profileId);
			return one === null ? [] : [one];
		}
		const needle = fold(query.trim());
		return savedProfiles.all
			.filter(
				({ name, favorite, id }) =>
					(needle !== "" || kind === "saved" || favorite) &&
					fold(name ?? "").includes(needle) &&
					privateHistory.person(id) === null,
			)
			.toSorted((a, b) => b.seenAt - a.seenAt);
	});

	const lookUp = (id: number) =>
		neighbours
			.open(linkTo.lookUp({ profileId: id, name: nameOfPerson(person) }))
			.then((opened) => {
				if (!opened) toast.error(t("added.mymeets.open.failed"));
			})
			.catch((error: unknown) => {
				console.error(error);
				toast.error(t("added.mymeets.open.failed"));
			});

	async function link(id: number) {
		try {
			await privateHistory.link({
				personId: params.personId,
				profile: { profileId: id, name: null, photo: null },
			});
			toast.success(t("added.private.person.linked"));
			goBack({ fallback: `/settings/history/${params.personId}` });
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		}
	}
</script>

<div
	class="flex min-h-14 items-center justify-between rounded-3xl bg-card px-4 font-medium"
>
	<span>{t("added.mymeets.dating.app")}</span>
	<span class="text-muted-foreground" translate="no">Grindr</span>
</div>
<label class="flex flex-col gap-2 text-sm font-semibold">
	{t("added.mymeets.dating.idOrName")}
	<Input
		bind:value={query}
		type="search"
		autocomplete="off"
		autocapitalize="off"
		spellcheck={false}
	/>
</label>
{#if profileId === null && query.trim() === ""}
	<ChoiceChips
		label={t("added.mymeets.dating.from")}
		options={(["favorites", "saved"] as const).map((value) => ({
			value,
			name: t(`added.mymeets.dating.${value}`),
		}))}
		selected={[kind]}
		onToggle={(value) => {
			kind = value;
			most = PAGE;
		}}
	/>
{/if}
{#if found.length > 0}
	<ul class="flex flex-col gap-1" data-slot="profiles-to-link">
		{#each found.slice(0, most) as { id, name, age, photos } (id)}
			<li class="flex min-h-17 items-center gap-3">
				<PersonPhoto
					name={name ?? ""}
					photo={photos[0] ?? null}
					profileId={id}
					class="size-13.5"
				/>
				<span class="min-w-0 flex-1 truncate font-semibold">
					<span translate="no"
						>{name || t("added.private.with.unnamed")}</span
					>{age === null ? "" : `, ${formatInteger(age)}`}
				</span>
				<Button
					variant="secondary"
					class="h-11 rounded-full px-4"
					href="/profile/{id}?for={params.personId}"
				>
					{t("added.mymeets.dating.preview")}
				</Button>
			</li>
		{/each}
	</ul>
	{#if found.length > most}
		<Button variant="ghost" onclick={() => (most += PAGE)}>
			{t("added.oldChats.more")}
		</Button>
	{/if}
{:else if profileId !== null}
	<div
		class="flex flex-1 flex-col items-center justify-center gap-2 py-14 text-center"
		role="status"
	>
		<span class="text-xl font-semibold">{profileId}</span>
		<span>{t("added.mymeets.dating.unknown")}</span>
	</div>
	<Button size="lg" onclick={() => void lookUp(profileId)}>
		{t("added.mymeets.dating.lookUp")}
	</Button>
	<Button size="lg" variant="secondary" onclick={() => void link(profileId)}>
		{t("added.mymeets.dating.without")}
	</Button>
{:else}
	<p class="py-10 text-center text-muted-foreground" role="status">
		{t("added.private.people.notFound")}
	</p>
{/if}
