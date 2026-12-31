<script lang="ts">
	import { goto } from "$app/navigation";
	import { page } from "$app/state";
	import ArrowLeftIcon from "phosphor-svelte/lib/ArrowLeftIcon";
	import LinkIcon from "phosphor-svelte/lib/LinkIcon";
	import { toast } from "svelte-sonner";

	import BackLink from "#lib/components/navigation/BackLink.svelte";
	import { screenRoot } from "#lib/components/navigation/stack/screen-root.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { knownProfile } from "#lib/meets/known.svelte.ts";
	import { faceOf, nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import {
		savedPhotos,
		savedProfiles,
	} from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import { goBack } from "#lib/util/history.ts";
	import { getNow } from "#lib/util/now.ts";
	import { factsOf } from "#mymeets/facts.ts";
	import Facts from "#mymeets/Facts.svelte";
	import { openHim } from "#mymeets/OpenHim.svelte";

	const { params }: { params: { profileId: string } } = $props();

	const profileId = $derived(Number(params.profileId));
	const saved = $derived(savedProfiles.of(profileId));
	const linked = $derived(privateHistory.person(profileId));
	const forPerson = $derived(
		privateHistory.personById(page.url.searchParams.get("for") ?? ""),
	);
	const face = $derived(faceOf({ person: linked, profileId }));
	const photos = $derived.by(() => {
		if (saved === null) return [];
		const [first] = saved.photos;
		return savedPhotos({
			...saved,
			// The small one is always there, the others only of some.
			photos: saved.photos.filter(
				(hash) => hash === first || saved.kept.includes(hash),
			),
		});
	});
	const about = $derived(knownProfile(profileId).aboutMe ?? "");

	let busy = $state(false);
	async function run(work: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			busy = false;
		}
	}

	const link = (personId: string) =>
		run(async () => {
			await privateHistory.link({
				personId,
				profile: {
					...{ profileId, name: saved?.name ?? null },
					photo: saved?.photos[0] ?? null,
				},
			});
			toast.success(t("added.private.person.linked"));
			await goto(`/settings/history/${personId}`, { replace: true });
		});
	const unlink = (personId: string) =>
		run(async () => {
			await privateHistory.unlink(personId);
			goBack({ fallback: `/settings/history/${personId}` });
		});
</script>

<main
	{@attach screenRoot}
	data-slot="profile-preview"
	class="fixed inset-0 flex flex-col bg-background pt-(--safe-area-top) px-safe"
>
	<div class="mx-auto flex min-h-0 w-full max-w-120 flex-1 flex-col">
		<div class="flex h-19 shrink-0 items-center pe-4">
			<BackLink
				href={forPerson ? `/settings/link/${forPerson.id}` : "/chat"}
				class="flex h-full w-19 shrink-0 items-center justify-center rounded-full -outline-offset-2"
			>
				<ArrowLeftIcon size={32} />
			</BackLink>
			<h1 class="min-w-0 flex-1 truncate">
				<span translate="no">{face.name || String(profileId)}</span
				>{saved?.age == null ? "" : `, ${formatInteger(saved.age)}`}
			</h1>
		</div>
		<div
			class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
		>
			{#if photos.length > 0}
				<div
					class="flex shrink-0 snap-x snap-mandatory gap-2 overflow-x-auto rounded-3xl"
					data-scroll-intent="x"
				>
					{#each photos as src, index (src)}
						<img
							{src}
							alt={t("added.vault.photo", {
								number: formatInteger(index + 1),
							})}
							draggable="false"
							class="h-90 w-full shrink-0 snap-center rounded-3xl bg-muted object-cover"
						/>
					{/each}
				</div>
			{/if}
			<Facts
				facts={[
					...factsOf({ profileId, person: linked, now: getNow() }),
					...(saved === null
						? []
						: [
								{
									name: t("added.mymeets.facts.saved"),
									value: formatDate({
										date: saved.seenAt,
										preset: "monthDay",
									}),
								},
							]),
				]}
			/>
			{#if about !== ""}
				<p
					class="px-1 whitespace-pre-line wrap-anywhere select-text"
					translate="no"
				>
					{about}
				</p>
			{/if}
		</div>
		<div
			class="flex shrink-0 flex-col gap-2.5 px-4 pt-2 pb-[calc(var(--safe-area-bottom)+1rem)]"
		>
			{#if forPerson !== null && linked === null}
				<Button
					size="lg"
					aria-busy={busy}
					onclick={() => link(forPerson.id)}
				>
					<LinkIcon weight="bold" />
					{t("added.mymeets.dating.linkTo", {
						name:
							nameOfPerson(forPerson) ||
							t("added.private.with.unnamed"),
					})}
				</Button>
			{/if}
			<Button
				size="lg"
				variant={forPerson === null ? "default" : "secondary"}
				onclick={() => openHim(profileId)}
			>
				{t("added.mymeets.open.button")}
			</Button>
			{#if linked !== null}
				<Button
					size="lg"
					variant="secondary"
					aria-busy={busy}
					onclick={() => unlink(linked.id)}
				>
					{t("added.private.person.unlink")}
				</Button>
			{/if}
		</div>
	</div>
</main>
