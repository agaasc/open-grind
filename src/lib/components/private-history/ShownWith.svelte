<script lang="ts">
	import DownloadSimpleIcon from "phosphor-svelte/lib/DownloadSimpleIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import TrashIcon from "phosphor-svelte/lib/TrashIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatDate, formatList } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		deletePicture,
		type Picture,
		savePicture,
	} from "#lib/mymeets/album.svelte.ts";
	import { setShownWith } from "#lib/mymeets/together.svelte.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import ShowWithSheet from "./ShowWithSheet.svelte";

	/** Under a photo: where it shows, keeping it, and deleting it. */
	let { picture, ondeleted }: { picture: Picture; ondeleted: () => void } =
		$props();

	let adding = $state(false);
	let deleting = $state(false);
	let busy = $state(false);

	type Place = { id: string; name: string; href: string | null };
	const places = $derived(
		picture.with.flatMap((id): Place[] => {
			const person = privateHistory.personById(id);
			if (person !== null)
				return [
					{
						id,
						href: `/settings/history/${id}`,
						name:
							nameOfPerson(person) ||
							t("added.private.with.unnamed"),
					},
				];
			const meeting = privateHistory.meetings.find(
				(one) => one.id === id,
			);
			return meeting === undefined
				? []
				: [
						{
							...{ id, href: null },
							name: formatDate({
								date: meeting.at,
								preset: "dayMonthYear",
							}),
						},
					];
		}),
	);

	async function run(work: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			console.error(error);
			toast.error(describePrivateError(error));
		} finally {
			busy = false;
		}
	}

	const takeAway = (id: string) =>
		run(async () => {
			await setShownWith({
				...{ media: picture.id, id, on: false, owner: picture.owner },
			});
			deleting = false;
		});
	const everywhere = () =>
		run(async () => {
			await deletePicture(picture);
			deleting = false;
			ondeleted();
		});
	const save = () =>
		run(async () => {
			if (await savePicture(picture))
				toast.success(t("added.vault.photosSaved"));
		});
</script>

<section class="flex flex-col gap-3" data-slot="shown-with">
	<h2 class="font-semibold">{t("added.mymeets.photo.shownWith")}</h2>
	<div class="flex flex-wrap gap-2">
		{#each places as { id, name, href } (id)}
			<svelte:element
				this={href === null ? "span" : "a"}
				{...href === null ? {} : { href }}
				class="flex min-h-10 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground"
				translate="no"
			>
				{name}
			</svelte:element>
		{/each}
		<Button
			variant="secondary"
			class="h-10 rounded-full px-4"
			onclick={() => (adding = true)}
		>
			<PlusIcon weight="bold" />
			{t("added.private.album.add")}
		</Button>
	</div>
</section>
<div class="flex gap-2">
	<Button
		size="lg"
		variant="secondary"
		class="flex-1"
		disabled={busy}
		onclick={save}
	>
		<DownloadSimpleIcon weight="bold" />
		{t("added.mymeets.photo.save")}
	</Button>
	<Button
		size="lg"
		variant="secondary"
		class="flex-1"
		onclick={() => (deleting = true)}
	>
		<TrashIcon weight="bold" />
		{t("common.actions.delete")}
	</Button>
</div>

<ShowWithSheet {picture} bind:open={adding} />
<ResponsiveDialog.Root bind:open={deleting}>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex flex-col gap-4">
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.mymeets.photo.delete")}
				</ResponsiveDialog.Title>
				{#if places.length > 0}
					<ResponsiveDialog.Description>
						{t("added.mymeets.photo.also", {
							names: formatList(places.map(({ name }) => name)),
						})}
					</ResponsiveDialog.Description>
				{/if}
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex flex-col gap-2.5 pb-2"
				drawerClass="px-4"
			>
				{#each places as { id, name } (id)}
					<Button
						size="lg"
						variant="secondary"
						disabled={busy}
						onclick={() => takeAway(id)}
					>
						{t("added.mymeets.photo.removeFrom", { name })}
					</Button>
				{/each}
				<Button
					size="lg"
					variant="destructive"
					disabled={busy}
					onclick={everywhere}
				>
					{t("added.mymeets.photo.everywhere")}
				</Button>
				<Button
					size="lg"
					variant="ghost"
					onclick={() => (deleting = false)}
				>
					{t("common.actions.cancel")}
				</Button>
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
