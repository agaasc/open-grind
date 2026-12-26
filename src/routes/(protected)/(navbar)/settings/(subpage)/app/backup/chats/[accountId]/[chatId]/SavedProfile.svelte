<script lang="ts">
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { ProfileState } from "../../../../../../../profile/[profileId]/profile-state.svelte";
	import ProfileBody from "../../../../../../../profile/[profileId]/ProfileBody.svelte";

	let {
		open = $bindable(),
		profile,
		photo,
		at,
		ourProfileId,
	}: {
		open: boolean;
		profile: Profile;
		photo: string | null;
		at: number;
		ourProfileId: number;
	} = $props();

	/** Only what was saved, so nothing is asked of Grindr. */
	const profileState = $derived(
		new ProfileState({
			...{ profileId: profile.profileId, ourProfileId },
			fetched: { profile, note: null },
		}),
	);
</script>

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[90dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.oldChats.profile")}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{t("added.oldChats.profileFrom", {
						date: formatDate({ date: at, preset: "monthDayYear" }),
					})}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="min-h-0 overflow-y-auto"
				drawerClass="px-2"
			>
				{#if photo !== null}
					<img
						src={photo}
						alt=""
						class="mx-auto size-48 rounded-3xl object-cover"
					/>
				{/if}
				<div class="[&>div]:pb-4!" data-slot="saved-profile">
					<ProfileBody {profileState} />
				</div>
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
