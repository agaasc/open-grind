<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import { onMount } from "svelte";
	import { SvelteMap, SvelteSet } from "svelte/reactivity";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { getFavoriteNotes } from "#lib/api/users/favorites.ts";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import NameSheet from "#lib/components/details/NameSheet.svelte";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import {
		giveNames,
		isNewName,
		type Owner,
		ownNameOf,
		wasDeclined,
	} from "#lib/details/details.svelte.ts";
	import { nameInProfile, namesInNote } from "#lib/details/find-name.ts";
	import { knownPeople } from "#lib/details/known-people.ts";
	import { t } from "#lib/i18n/index.ts";
	import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";

	type Found = {
		owner: Owner;
		from: "note" | "profile";
		/** Our note, empty when there is none. */
		note: string;
		about: string | null;
		sure: boolean;
	};

	const sources = ["note", "profile"] as const;
	type Source = (typeof sources)[number];

	let all = $state.raw<Found[] | null>(null);
	let looking = $state.raw<readonly Source[]>(sources);
	const found = $derived(
		all?.filter(({ from }) => looking.includes(from)) ?? null,
	);
	let failure = $state.raw<Error | null>(null);
	let saving = $state(false);
	let changing = $state.raw<Found | null>(null);
	/** The name that would be saved for each. */
	const names = new SvelteMap<number, string>();
	const ticked = new SvelteSet<number>();

	async function look() {
		all = null;
		failure = null;
		try {
			const notes = new Map(
				(await getFavoriteNotes()).map(
					({ counterpartyId, notes: note }) => [counterpartyId, note],
				),
			);
			await savedProfiles.load().catch(console.error);
			const people = await knownPeople([...notes.keys()]);
			names.clear();
			ticked.clear();
			const list: Found[] = [];
			for (const { owner, about } of people) {
				const { profileId } = owner;
				if (ownNameOf(profileId) !== null) continue;
				const note = notes.get(profileId) ?? "";
				const [inNote] = namesInNote(note);
				const onProfile = nameInProfile({
					displayName: owner.name,
					about,
				});
				const best =
					onProfile === null ||
					inNote?.sure ||
					(inNote !== undefined && !onProfile.sure)
						? inNote && { ...inNote, from: "note" as const }
						: { ...onProfile, from: "profile" as const };
				if (best === undefined || wasDeclined(profileId, best.name))
					continue;
				// The same as on Grindr is worth keeping too: he may change it.
				const { name, sure } = best;
				const from = isNewName(owner, name) ? best.from : "profile";
				list.push({ owner, from, note, about, sure });
				names.set(profileId, name);
				if (sure) ticked.add(profileId);
			}
			all = list.sort((a, b) => Number(b.sure) - Number(a.sure));
		} catch (error) {
			console.error(error);
			failure = error instanceof Error ? error : new Error(String(error));
		}
	}

	onMount(() => void look());

	const picked = $derived(
		(found ?? []).filter(({ owner }) => ticked.has(owner.profileId)),
	);
	const allTicked = $derived(picked.length === found?.length);

	function tickAll() {
		const wanted = !allTicked;
		for (const { owner } of found ?? [])
			if (wanted) ticked.add(owner.profileId);
			else ticked.delete(owner.profileId);
	}

	function toggle(profileId: number) {
		if (!ticked.delete(profileId)) ticked.add(profileId);
	}

	async function save() {
		if (saving) return;
		saving = true;
		const count = picked.length;
		const saved = new Set(picked.map(({ owner }) => owner.profileId));
		try {
			await giveNames(
				picked.map(({ owner }) => ({
					owner,
					name: names.get(owner.profileId) ?? "",
				})),
			);
			toast.success(t("added.names.savedCount", { count }));
			all = (all ?? []).filter(
				({ owner }) => !saved.has(owner.profileId),
			);
			for (const id of saved) ticked.delete(id);
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.names.saveFailed"), error });
		} finally {
			saving = false;
		}
	}
</script>

{#if failure !== null}
	<ApiErrorDisplay error={failure} onRetry={() => void look()} />
{:else if found === null}
	<Spinner class="mx-auto my-8 size-8" />
{:else}
	<div class="flex flex-col gap-1">
		<h2 class="text-lg font-semibold" role="status">
			{t("added.names.found", { count: found.length })}
		</h2>
		<p class="text-sm text-muted-foreground">
			{t("added.names.foundNote")}
		</p>
	</div>
	<ChoiceChips
		label={t("added.names.where")}
		options={[
			{ value: "note", name: t("added.names.inNotes") },
			{ value: "profile", name: t("added.names.onProfiles") },
		]}
		selected={looking}
		onToggle={(source) =>
			(looking = looking.includes(source)
				? looking.filter((one) => one !== source)
				: [...looking, source])}
	/>
	{#if found.length > 0}
		<Button variant="secondary" class="self-end" onclick={tickAll}>
			{t(allTicked ? "added.names.tickNone" : "added.names.tickAll")}
		</Button>
		<ul class="flex flex-col">
			{#each found as one (one.owner.profileId)}
				{@const { profileId, photo, name: onGrindr } = one.owner}
				{@const name = names.get(profileId) ?? ""}
				{@const on = ticked.has(profileId)}
				<li class="flex min-h-21 items-center border-b">
					<button
						type="button"
						onclick={() => (changing = one)}
						aria-label={t("added.names.a11y.change", { name })}
						class="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-start"
					>
						<UserAvatar
							mediaHash={photo}
							{profileId}
							class="size-12 shrink-0 overflow-hidden rounded-full"
						/>
						<span
							class="flex min-w-0 flex-1 flex-col gap-0.5"
							translate="no"
						>
							<span class="flex items-baseline gap-2">
								<span class="truncate font-semibold"
									>{name}</span
								>
								<span
									class="min-w-0 truncate text-sm text-muted-foreground"
								>
									{onGrindr ?? ""}
								</span>
							</span>
							<span
								class="line-clamp-2 text-sm wrap-anywhere text-muted-foreground"
							>
								{one.from === "note" || one.note.trim() !== ""
									? one.note
									: (one.about ?? "")}
							</span>
							<span
								class="text-sm text-muted-foreground"
								translate="yes"
							>
								{t(
									one.from === "note"
										? "added.names.fromNote"
										: "added.names.fromProfile",
								)}
							</span>
							{#if !one.sure}
								<span
									class="text-sm text-primary"
									translate="yes"
								>
									{t("added.names.unsure")}
								</span>
							{/if}
						</span>
					</button>
					<button
						type="button"
						role="checkbox"
						aria-checked={on}
						aria-label={t("added.names.a11y.save", { name })}
						onclick={() => toggle(profileId)}
						class="grid min-h-14 w-14 shrink-0 place-items-center"
					>
						<span
							class={[
								"grid size-6.5 place-items-center rounded-full",
								on
									? "bg-primary text-primary-foreground"
									: "border-2 border-muted-foreground/60",
							]}
						>
							{#if on}<CheckIcon
									weight="bold"
									class="size-4"
								/>{/if}
						</span>
					</button>
				</li>
			{/each}
		</ul>
		<Button
			size="lg"
			disabled={picked.length === 0 || saving}
			onclick={() => void save()}
		>
			{t("added.names.saveCount", { count: picked.length })}
		</Button>
	{/if}
	<p class="text-sm text-muted-foreground">{t("added.phones.private")}</p>
{/if}

<NameSheet
	bind:open={() => changing !== null, (open) => !open && (changing = null)}
	onGrindr={changing?.owner.name ?? null}
	current={names.get(changing?.owner.profileId ?? -1) ?? null}
	note={changing?.note ?? ""}
	about={changing?.about ?? null}
	written={null}
	onsave={(name) => {
		const id = changing?.owner.profileId;
		if (id !== undefined) {
			names.set(id, name);
			ticked.add(id);
		}
		return Promise.resolve(true);
	}}
/>
