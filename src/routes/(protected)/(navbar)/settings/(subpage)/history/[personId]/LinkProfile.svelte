<script lang="ts">
	import LinkIcon from "phosphor-svelte/lib/LinkIcon";
	import { toast } from "svelte-sonner";

	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { knownProfiles } from "#lib/private-history/known-profiles.ts";
	import {
		profileById,
		readProfileId,
	} from "#lib/private-history/profile-by-id.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { ProfileOfPerson } from "#lib/private-history/private-history-state.svelte.ts";

	let { personId }: { personId: string } = $props();

	let open = $state(false);
	let query = $state("");
	let busy = $state(false);

	const profileId = $derived(open ? readProfileId(query) : null);
	const profiles = $derived(
		open && profileId === null ? knownProfiles(query) : [],
	);
	const alreadyHis = $derived(
		profileId === null ? null : privateHistory.person(profileId),
	);
	/** Undefined while it is looked up, null when Grindr shows nobody. */
	let byId = $state.raw<ProfileOfPerson | null | undefined>();

	$effect(() => {
		byId = undefined;
		if (profileId === null) return;
		let current = true;
		// Typed digit by digit, only the last one is worth asking for.
		const timer = setTimeout(() => {
			profileById(profileId)
				.catch((error: unknown) => {
					console.error(error);
					return null;
				})
				.then((profile) => {
					if (current) byId = profile;
				});
		}, 400);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});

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

<Button
	variant="secondary"
	size="lg"
	class="flex-1"
	onclick={() => {
		query = "";
		open = true;
	}}
>
	<LinkIcon weight="bold" />
	{t("added.private.person.profile.link")}
</Button>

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
				class="flex min-h-0 flex-col gap-2 pt-1 pb-2"
				drawerClass="px-4"
			>
				<Input
					bind:value={query}
					aria-label={t("added.private.person.linkSearch")}
					placeholder={t("added.private.person.linkSearch")}
					autocomplete="off"
				/>
				{#if profileId !== null}
					<div
						class="flex min-h-40 flex-col gap-3 px-2 pt-2"
						data-slot="profile-by-id"
						aria-live="polite"
					>
						{#if byId === undefined}
							<div class="flex justify-center py-6">
								<Spinner />
							</div>
						{:else}
							<div class="flex items-center gap-3">
								<PersonPhoto
									name={byId?.name ?? ""}
									photo={byId?.photo ?? null}
									{profileId}
									class="size-14"
								/>
								<div class="flex min-w-0 flex-col">
									<span
										class="truncate font-medium"
										translate="no"
									>
										{nameFor(profileId, byId?.name) ||
											t("added.private.person.linkId", {
												id: String(profileId),
											})}
									</span>
									<span class="text-sm text-muted-foreground">
										{#if byId === null}
											{t(
												"added.private.person.linkIdUnknown",
											)}
										{:else}
											{t("added.private.person.linkId", {
												id: String(profileId),
											})}
										{/if}
									</span>
								</div>
							</div>
							{#if alreadyHis}
								<p class="text-sm text-muted-foreground">
									{t("added.private.person.linkIdKnown", {
										name:
											nameOfPerson(alreadyHis) ||
											t("added.private.with.unnamed"),
									})}
								</p>
							{/if}
							<Button
								size="lg"
								disabled={busy}
								onclick={() =>
									link(
										byId ?? {
											profileId,
											name: null,
											photo: null,
										},
									)}
							>
								{t("added.private.person.linkIdAction")}
							</Button>
						{/if}
					</div>
				{:else}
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
										profileId={profile.profileId}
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
				{/if}
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
