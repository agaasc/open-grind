<script lang="ts">
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatDate, formatList } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Picture } from "#lib/mymeets/album.svelte.ts";
	import { setShownWith } from "#lib/mymeets/together.svelte.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { fold } from "#lib/search/match.ts";
	import PersonPhoto from "./PersonPhoto.svelte";

	/** Adds a photo to someone else, or to a meet. */
	let { picture, open = $bindable() }: { picture: Picture; open: boolean } =
		$props();

	const MOST = 30;
	let query = $state("");
	$effect(() => {
		if (open) query = "";
	});

	const nameOf = (id: string) =>
		nameOfPerson(privateHistory.personById(id)) ||
		t("added.private.with.unnamed");
	const needle = $derived(fold(query.trim()));
	const people = $derived(
		privateHistory.people
			.filter(
				(person) =>
					!picture.with.includes(person.id) &&
					fold(nameOfPerson(person)).includes(needle),
			)
			.slice(0, MOST),
	);
	const meetings = $derived(
		privateHistory.meetings
			.filter(
				({ id, people }) =>
					!picture.with.includes(id) &&
					(needle === ""
						? people.some((one) => picture.with.includes(one))
						: people.some((one) =>
								fold(nameOf(one)).includes(needle),
							)),
			)
			.slice(0, MOST),
	);

	const add = (id: string) =>
		setShownWith({
			...{ media: picture.id, id, on: true, owner: picture.owner },
		}).then(
			() => (open = false),
			(error: unknown) => {
				console.error(error);
				toast.error(t("added.private.errors.saveFailed"));
			},
		);
</script>

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex max-h-[85dvh] flex-col gap-4">
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.mymeets.photo.showWith")}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-1 pb-2"
				drawerClass="px-4"
			>
				<Input
					bind:value={query}
					type="search"
					aria-label={t("added.private.people.search")}
					placeholder={t("added.private.people.search")}
					autocomplete="off"
				/>
				{#each people as person (person.id)}
					<Button
						variant="ghost"
						class="h-auto min-h-14 justify-start gap-3 px-1"
						onclick={() => void add(person.id)}
					>
						<PersonPhoto
							name={person.name}
							photo={person.photo}
							own={person}
						/>
						<span class="min-w-0 truncate" translate="no">
							{nameOf(person.id)}
						</span>
					</Button>
				{/each}
				{#if meetings.length > 0}
					<h3 class="px-1 pt-3 pb-1 text-sm font-semibold">
						{t("added.mymeets.photo.meets")}
					</h3>
					{#each meetings as { id, at, people: who } (id)}
						<Button
							variant="ghost"
							class="h-auto min-h-12 justify-between gap-3 px-1"
							onclick={() => void add(id)}
						>
							<span>
								{formatDate({
									date: at,
									preset: "monthDayYear",
								})}
							</span>
							<span
								class="min-w-0 truncate text-muted-foreground"
								translate="no"
							>
								{formatList(who.map(nameOf))}
							</span>
						</Button>
					{/each}
				{/if}
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
