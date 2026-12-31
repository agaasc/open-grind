<script lang="ts">
	import HealthSettings from "#og/(protected)/(navbar)/settings/(subpage)/health/+page.svelte";
	import IntoSettings from "#og/(protected)/(navbar)/settings/(subpage)/into/+page.svelte";
	import PrivateSettings from "#og/(protected)/(navbar)/settings/(subpage)/app/private/PrivateSettings.svelte";
	import BackupSection from "#lib/components/archive/BackupSection.svelte";
	import ExportPart from "#lib/components/archive/ExportPart.svelte";
	import SyncSection from "#lib/components/archive/SyncSection.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { scrollsToTopOnStatusBarTap } from "#lib/platform/status-bar-tap.ts";
	import { settingsTab } from "./settings-tab.svelte";
	import { subpages } from "./subpages";

	/** The page that is chosen in the list, on a wide screen. */
	const title = $derived(
		subpages[
			settingsTab.open.replace(
				"/settings",
				"/(protected)/(navbar)/settings/(subpage)",
			)
		]?.title,
	);
</script>

{#key settingsTab.open}
	<section
		data-slot="settings-beside"
		class="h-full overflow-y-auto overscroll-contain px-6 pt-5 pb-nav-clear"
		{@attach scrollsToTopOnStatusBarTap}
	>
		<div class="mx-auto flex max-w-160 flex-col gap-3">
			{#if title !== undefined}
				<h2 class="px-1 pb-1 text-2xl font-semibold">{t(title)}</h2>
			{/if}
			{#if settingsTab.open === "/settings/app/backup/folder"}
				<SyncSection />
			{:else if settingsTab.open === "/settings/reminders"}
				<PrivateSettings part="reminders" />
			{:else if settingsTab.open === "/settings/health"}
				<HealthSettings />
			{:else if settingsTab.open === "/settings/into"}
				<IntoSettings />
			{:else if settingsTab.open === "/settings/app/private"}
				<PrivateSettings part="lists" />
			{:else if settingsTab.open === "/settings/app/backup/export"}
				<ExportPart />
			{:else if settingsTab.open === "/settings/app/backup"}
				<BackupSection />
			{/if}
		</div>
	</section>
{/key}
