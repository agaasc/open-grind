<script lang="ts">
	import LinkIcon from "phosphor-svelte/lib/LinkIcon";
	import { toast } from "svelte-sonner";

	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { knownProfiles } from "#lib/private-history/known-profiles.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { ProfileOfPerson } from "#lib/private-history/private-history-state.svelte.ts";

	let { personId }: { personId: string } = $props();

	let open = $state(false);
	let query = $state("");
	let busy = $state(false);

	const profiles = $derived(open ? knownProfiles(query) : []);

	async function link(profile: ProfileOfPerson) {
		if (busy) return;
		busy = true;
		try {
			await privateHistory.link({ personId, profile });
			open = false;
			toast.success(t("added.private.person.linked"));
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			busy = false;
		}
	}
</script>

<div class="flex items-center justify-between gap-3">
	<p class="text-sm text-muted-foreground">
		{t("added.private.people.notOnGrindr")}
	</p>
	<Button
		variant="secondary"
		onclick={() => {
			query = "";
			open = true;
		}}
	>
		<LinkIcon weight="bold" />
		{t("added.private.person.link")}
	</Button>
</div>

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[85dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.private.person.link")}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{t("added.private.person.linkDescription")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-2 pb-2"
				drawerClass="px-4"
			>
				<Input
					bind:value={query}
					aria-label={t("added.private.with.search")}
					placeholder={t("added.private.with.search")}
					autocomplete="off"
				/>
				<ul class="flex min-h-40 flex-col overflow-y-auto">
					{#each profiles as profile (profile.profileId)}
						<li>
							<Button
								variant="ghost"
								class="h-13 w-full justify-start gap-3 px-2"
								disabled={busy}
								onclick={() => link(profile)}
							>
								<PersonPhoto
									name={profile.name ?? ""}
									photo={profile.photo}
									class="size-10"
								/>
								<span class="truncate" translate="no">
									{profile.name}
								</span>
							</Button>
						</li>
					{:else}
						<li class="px-2 py-4 text-sm text-muted-foreground">
							{t("added.private.person.linkNone")}
						</li>
					{/each}
				</ul>
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
