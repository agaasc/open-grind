<script lang="ts">
	import { toast } from "svelte-sonner";

	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { peopleToLink } from "#lib/private-history/people.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { ProfileOfPerson } from "#lib/private-history/private-history-state.svelte.ts";

	let {
		profile,
		open = $bindable(),
		onlinked,
	}: {
		profile: ProfileOfPerson;
		open: boolean;
		onlinked?: () => void;
	} = $props();

	let query = $state("");
	let busy = $state(false);

	$effect(() => {
		if (open) query = "";
	});

	const rows = $derived(
		open
			? peopleToLink({
					people: privateHistory.people,
					meetings: privateHistory.meetings,
					profile,
					query,
					nameOf: nameOfPerson,
				})
			: [],
	);

	async function choose(personId: string) {
		if (busy) return;
		busy = true;
		try {
			await privateHistory.linkFromProfile({ personId, profile });
			open = false;
			toast.success(t("added.private.fromJournal.done"));
			onlinked?.();
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			busy = false;
		}
	}
</script>

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[85dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.private.fromJournal.title")}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{t("added.private.fromJournal.description")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-2 pt-1 pb-2"
				drawerClass="px-4"
			>
				<Input
					bind:value={query}
					aria-label={t("added.private.people.search")}
					placeholder={t("added.private.people.search")}
					autocomplete="off"
				/>
				<ul
					class="flex min-h-40 flex-col overflow-y-auto"
					data-slot="journal-people"
				>
					{#each rows as { person, meetings, last } (person.id)}
						<li>
							<Button
								variant="ghost"
								class="h-auto min-h-14 w-full justify-start gap-3 px-2 text-start"
								disabled={busy}
								onclick={() => choose(person.id)}
							>
								<PersonPhoto
									name={person.name}
									photo={person.photo}
									own={person}
									class="size-11"
								/>
								<span class="flex min-w-0 flex-col">
									<span class="truncate" translate="no">
										{nameOfPerson(person) ||
											t("added.private.with.unnamed")}
									</span>
									<span
										class="text-xs font-normal whitespace-normal text-muted-foreground"
									>
										{t("added.private.people.meetings", {
											count: meetings,
										})}{#if last !== null}, {t(
												"added.private.people.last",
												{
													date: formatDate({
														date: new Date(last),
														preset: "monthDayYear",
													}),
												},
											)}{/if}
										{#if person.profileId !== null}
											<span class="block">
												{t(
													"added.private.fromJournal.otherProfile",
												)}
											</span>
										{/if}
									</span>
								</span>
							</Button>
						</li>
					{:else}
						<li class="px-2 py-4 text-sm text-muted-foreground">
							{t("added.private.people.notFound")}
						</li>
					{/each}
				</ul>
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
