<script lang="ts">
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		preferencesSnapshot,
		setPreferences,
	} from "#lib/app-data/preferences.svelte.ts";
	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { t } from "#lib/i18n/index.ts";
	import {
		forgetOldProfiles,
		savedProfiles,
	} from "#lib/saved-profiles/saved-profiles.svelte.ts";

	const KEEP = [
		{ days: 30, name: "added.savedProfiles.days30" },
		{ days: 90, name: "added.savedProfiles.days90" },
		{ days: 365, name: "added.savedProfiles.year" },
		{ days: null, name: "added.savedProfiles.always" },
	] as const;

	let size = $state<number | null>(null);
	let asking = $state(false);

	const held = $derived(
		size === null
			? undefined
			: `${t("added.savedProfiles.count", { count: savedProfiles.count })}, ${t("added.savedProfiles.heldSize", { size: describeCacheSize(size) })}`,
	);
	const settings = $derived(preferencesSnapshot());

	const measure = async () => {
		size = await savedProfiles.size();
	};
	onMount(() => {
		measure().catch((error: unknown) => console.error(error));
	});

	async function run(work: () => Promise<void>) {
		try {
			await work();
			await measure();
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.savedProfiles.failed"), error });
		}
	}
</script>

<SwitchField
	title={t("added.savedProfiles.save")}
	description={held}
	bind:checked={
		() => settings.saveProfiles,
		(saveProfiles: boolean) =>
			void run(() => setPreferences({ saveProfiles }))
	}
/>
<section class="flex flex-col gap-3 rounded-2xl border p-5">
	<h2 class="font-medium">{t("added.savedProfiles.keepFor")}</h2>
	<div class="flex flex-wrap gap-2">
		{#each KEEP as { days, name } (days)}
			{@const on = settings.keepProfilesDays === days}
			<Button
				variant={on ? "default" : "secondary"}
				class="h-11 rounded-full px-4"
				aria-pressed={on}
				onclick={() =>
					void run(async () => {
						await setPreferences({ keepProfilesDays: days });
						await forgetOldProfiles();
					})}
			>
				{t(name)}
			</Button>
		{/each}
	</div>
	<p class="text-sm text-muted-foreground">
		{t("added.savedProfiles.keepNote")}
	</p>
</section>
<section class="flex flex-col gap-1.5 rounded-2xl border p-5">
	<h2 class="font-medium">{t("added.savedProfiles.notSaved")}</h2>
	<p class="text-sm text-muted-foreground">
		{t("added.savedProfiles.notSavedNote")}
	</p>
</section>
<Button
	variant="secondary"
	size="lg"
	disabled={savedProfiles.count === 0}
	onclick={() => (asking = true)}
>
	{t("added.savedProfiles.clear")}
</Button>

<AlertDialog.Root bind:open={asking}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.savedProfiles.clearTitle")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.savedProfiles.clearNote")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action
				variant="destructive"
				onclick={() =>
					void run(async () => {
						await savedProfiles.clear();
						toast.success(t("added.savedProfiles.cleared"));
					})}
			>
				{t("added.savedProfiles.clear")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
