<script lang="ts">
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let { profileId }: { profileId: number } = $props();

	const person = $derived(
		privateHistory.settings.showInChats
			? privateHistory.person(profileId)
			: null,
	);
</script>

{#if person?.status === "notForMe" || person?.status === "notIntoMe"}
	<div
		data-slot="private-status-banner"
		class="pointer-events-auto flex items-center gap-3 rounded-2xl border border-border bg-popover p-3 text-sm shadow-lg"
	>
		<StatusIcon
			status={person.status}
			named={false}
			class="size-6 shrink-0"
		/>
		<div class="flex min-w-0 flex-1 flex-col">
			<span class="font-semibold">
				{person.status === "notForMe"
					? t("added.private.banner.notForMe")
					: t("added.private.banner.notIntoMe")}
			</span>
			{#if person.statusAt !== null}
				<span class="text-muted-foreground">
					{t("added.private.banner.since", {
						date: formatDate({
							date: new Date(person.statusAt),
							preset: "monthDayYear",
						}),
					})}
				</span>
			{/if}
			{#if person.note !== ""}
				<span class="line-clamp-2 wrap-anywhere" translate="no">
					{person.note}
				</span>
			{/if}
		</div>
		<a
			href="/profile/{profileId}"
			class="flex min-h-11 shrink-0 items-center font-medium text-primary"
		>
			{t("added.private.banner.change")}
		</a>
	</div>
{/if}
