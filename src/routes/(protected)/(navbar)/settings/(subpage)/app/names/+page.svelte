<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import { onMount } from "svelte";
	import { SvelteMap, SvelteSet } from "svelte/reactivity";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { getFavoriteNotes } from "#lib/api/users/favorites.ts";
	import { getProfiles } from "#lib/api/users/profiles.ts";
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
	} from "#lib/details/details.svelte.ts";
	import { namesInNote } from "#lib/details/find-name.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";

	type Found = { owner: Owner; note: string; sure: boolean };

	let found = $state.raw<Found[] | null>(null);
	let notes = $state(0);
	let failure = $state.raw<Error | null>(null);
	let saving = $state(false);
	let changing = $state.raw<Found | null>(null);
	/** The name that would be saved for each. */
	const names = new SvelteMap<number, string>();
	const ticked = new SvelteSet<number>();

	async function look() {
		found = null;
		failure = null;
		try {
			const all = (await getFavoriteNotes()).filter(
				({ notes: note }) => note.trim() !== "",
			);
			notes = all.length;
			const named = all.flatMap(
				({ counterpartyId: profileId, notes: note }) => {
					const [best] = namesInNote(note);
					return best === undefined || ownNameOf(profileId) !== null
						? []
						: [{ profileId, note, ...best }];
				},
			);
			const profiles = new Map(
				(
					await getProfiles(named.map(({ profileId }) => profileId))
				).map((profile) => [profile.profileId, profile]),
			);
			names.clear();
			ticked.clear();
			const list: Found[] = [];
			for (const { profileId, note, name, sure } of named) {
				const profile = profiles.get(profileId);
				const saved = savedProfiles.of(profileId);
				const owner = {
					profileId,
					name: profile?.displayName ?? (saved?.name || null),
					photo: profile?.medias?.[0]?.mediaHash ?? null,
				};
				if (!isNewName(owner, name)) continue;
				list.push({ owner, note, sure });
				names.set(profileId, name);
				if (sure) ticked.add(profileId);
			}
			found = list.sort((a, b) => Number(b.sure) - Number(a.sure));
		} catch (error) {
			console.error(error);
			failure = error instanceof Error ? error : new Error(String(error));
		}
	}

	onMount(() => void look());

	const picked = $derived(
		(found ?? []).filter(({ owner }) => ticked.has(owner.profileId)),
	);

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
			found = (found ?? []).filter(
				({ owner }) => !saved.has(owner.profileId),
			);
			ticked.clear();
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
			{t("added.names.foundNote", { notes: formatInteger(notes) })}
		</p>
	</div>
	{#if found.length > 0}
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
								{one.note}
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
