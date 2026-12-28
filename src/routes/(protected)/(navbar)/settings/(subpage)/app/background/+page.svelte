<script lang="ts">
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		preferencesLoaded,
		preferencesSnapshot,
		setPreferences,
	} from "#lib/app-data/preferences.svelte.ts";
	import RadioList from "#lib/components/shared/RadioList.svelte";
	import RadioListItem from "#lib/components/shared/RadioListItem.svelte";
	import RadioMark from "#lib/components/shared/RadioMark.svelte";
	import * as Item from "#lib/components/ui/item/index.ts";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { runningWork } from "#lib/keep-alive/keep-alive.svelte.ts";
	import { localNoticesOn } from "#lib/push/local-notices.ts";
	import { mayUseLocation } from "#lib/keep-alive/permission.ts";

	let busy = $state(false);

	const mode = $derived(preferencesSnapshot().keepAlive);
	const running = $derived(runningWork());

	async function choose(keepAlive: "off" | "work" | "always") {
		busy = true;
		try {
			if (mode === "off" && !(await mayUseLocation())) {
				toast.error(t("added.keepAlive.noLocation"));
				return;
			}
			await setPreferences({ keepAlive });
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: t("settings.setting.errors.saveFailed"),
				error,
			});
		} finally {
			busy = false;
		}
	}
</script>

<SwitchField
	title={t("added.keepAlive.switch")}
	description={t("added.keepAlive.when")}
	disabled={!preferencesLoaded()}
	{busy}
	bind:checked={
		() => mode !== "off", (on) => void choose(on ? "work" : "off")
	}
/>
{#if localNoticesOn()}
	<p class="px-1 text-sm text-primary">
		{t("added.keepAlive.forNotices")}
	</p>
{:else if mode === "off"}
	<p class="px-1 text-sm text-muted-foreground">
		{t("added.keepAlive.offNote")}
	</p>
{:else}
	<section class="flex flex-col gap-2">
		<h2
			id="keep-alive-how-long"
			class="px-1 text-sm font-medium text-muted-foreground"
		>
			{t("added.keepAlive.howLong")}
		</h2>
		<RadioList
			aria-labelledby="keep-alive-how-long"
			value={mode}
			onValueChange={(value) =>
				void choose(value === "always" ? "always" : "work")}
		>
			{#each ["work", "always"] as const as value (value)}
				<RadioListItem {value}>
					{#snippet children({ checked })}
						<Item.Content>
							<Item.Title>
								{t(`added.keepAlive.${value}.title`)}
							</Item.Title>
							<Item.Description>
								{t(`added.keepAlive.${value}.description`)}
							</Item.Description>
						</Item.Content>
						<Item.Actions>
							<RadioMark {checked} />
						</Item.Actions>
					{/snippet}
				</RadioListItem>
			{/each}
		</RadioList>
	</section>
{/if}
<section class="flex flex-col gap-2" data-slot="running-work">
	<h2 class="px-1 text-sm font-medium text-muted-foreground">
		{t("added.keepAlive.running")}
	</h2>
	{#if running.length === 0}
		<p class="px-1 text-sm">{t("added.keepAlive.nothing")}</p>
	{:else}
		<ul class="flex flex-col gap-4 rounded-2xl border p-4">
			{#each running as { name, progress }, index (index)}
				<li class="flex flex-col gap-2 text-sm">
					<div class="flex justify-between gap-3">
						<span class="font-medium">{t(name)}</span>
						{#if progress}
							<span class="text-muted-foreground">
								{t("added.keepAlive.progress", {
									done: formatInteger(progress.done),
									total: formatInteger(progress.total),
								})}
							</span>
						{/if}
					</div>
					{#if progress && progress.total > 0}
						<Progress
							value={progress.done}
							max={progress.total}
							aria-label={t(name)}
						/>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>
{#if mode !== "off"}
	<p class="rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
		{t("added.keepAlive.note")}
	</p>
{/if}
