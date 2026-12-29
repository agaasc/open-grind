<script lang="ts">
	import { goto } from "$app/navigation";
	import EyeSlashIcon from "phosphor-svelte/lib/EyeSlashIcon";
	import FlagIcon from "phosphor-svelte/lib/FlagIcon";
	import PencilSimpleIcon from "phosphor-svelte/lib/PencilSimpleIcon";
	import ProhibitIcon from "phosphor-svelte/lib/ProhibitIcon";

	import { blockUser } from "#lib/api/browse/blocks.ts";
	import { hideUser } from "#lib/api/browse/hides.ts";
	import { showBlockFailure } from "#lib/components/report/block-failure.ts";
	import ReportSheet from "#lib/components/report/ReportSheet.svelte";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.ts";
	import { givenTo } from "#lib/details/details.svelte.ts";
	import { detailsHref } from "#lib/details/open-details.svelte.ts";
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		applyViewabilityChange,
		type PendingViewabilityChange,
	} from "../profile-state.svelte";
	import ProfileMenu from "./ProfileMenu.svelte";

	let {
		profileId,
		changingViewability,
		markBlocked,
		markHidden,
		onUnblock,
	}: {
		profileId: number;
		changingViewability: boolean;
		markBlocked: () => PendingViewabilityChange;
		markHidden: () => PendingViewabilityChange;
		onUnblock?: () => void;
	} = $props();

	let reportOpen = $state(false);
	const detailed = $derived(Object.keys(givenTo(profileId)).length > 0);

	function block() {
		void applyViewabilityChange({
			change: markBlocked,
			request: () => blockUser({ profileId }),
			showFailure: showBlockFailure,
		});
	}
</script>

<ProfileMenu {profileId} disabled={changingViewability}>
	{#if extra("details")}
		<DropdownMenu.Item
			data-slot="edit-details"
			onSelect={() => void goto(detailsHref(profileId))}
		>
			<PencilSimpleIcon class="size-5" />
			{t(detailed ? "added.details.edit" : "added.details.add")}
		</DropdownMenu.Item>
	{/if}
	<DropdownMenu.Item onSelect={() => (reportOpen = true)}>
		<FlagIcon class="size-5" />
		{t("profile.topNav.actionsMenu.report")}
	</DropdownMenu.Item>
	<DropdownMenu.Item
		onSelect={() =>
			applyViewabilityChange({
				change: markHidden,
				request: () => hideUser({ profileId }),
				failureLabel: t("common.viewability.errors.hideFailed"),
			})}
	>
		<EyeSlashIcon class="size-5" />
		{t("profile.topNav.actionsMenu.hide")}
	</DropdownMenu.Item>
	<DropdownMenu.Item onSelect={onUnblock ?? block}>
		<ProhibitIcon class="size-5" />
		{onUnblock
			? t("profile.blocked.unblock")
			: t("profile.topNav.actionsMenu.block")}
	</DropdownMenu.Item>
</ProfileMenu>

<ReportSheet
	bind:open={reportOpen}
	target={{ kind: "profile", profileId }}
	onBlock={block}
/>
