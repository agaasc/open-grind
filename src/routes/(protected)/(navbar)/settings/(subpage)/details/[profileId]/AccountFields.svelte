<script lang="ts">
	import { NETWORK_ICONS } from "#lib/components/socials/network-icons.ts";
	import { t } from "#lib/i18n/index.ts";
	import { byNumber, networkName } from "#lib/socials/networks.ts";
	import SocialField from "../../profile/fields/SocialField.svelte";
	import { type AccountRow, isWrong } from "./account-rows";

	let {
		rows = $bindable(),
		checked,
	}: {
		rows: AccountRow[];
		/** After saving was tried, so nobody is told while he still types. */
		checked: boolean;
	} = $props();
</script>

{#each rows as row, index (index)}
	<div
		class="flex flex-col gap-1.5"
		data-slot="account-field"
		data-wrong={(checked && isWrong(row)) || undefined}
	>
		<SocialField
			label={networkName(row.network) ?? t("added.socials.other")}
			bind:value={
				() => row.typed,
				(typed) =>
					(rows = rows.map((one, at) =>
						at === index ? { ...one, typed } : one,
					))
			}
			icon={NETWORK_ICONS[row.network]}
			maxLength={200}
			placeholder={byNumber(row.network)
				? t("added.phones.field")
				: undefined}
		/>
		{#if checked && isWrong(row)}
			<p class="px-1 text-xs text-destructive">
				{byNumber(row.network)
					? t("added.details.wrongNumber")
					: t("added.details.wrongAccount")}
			</p>
		{/if}
	</div>
{/each}
