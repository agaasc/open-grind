<script lang="ts">
	import StarIcon from "phosphor-svelte/lib/StarIcon";

	import { Toggle } from "#lib/components/ui/toggle/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { PrivateSettings } from "#lib/private-history/model.ts";
	import NameListEditor from "./NameListEditor.svelte";

	let {
		settings,
		onChange,
	}: {
		settings: PrivateSettings;
		onChange: (change: Partial<PrivateSettings>) => void;
	} = $props();

	function toggle(tag: string) {
		onChange({
			myKinks: settings.myKinks.includes(tag)
				? settings.myKinks.filter((other) => other !== tag)
				: [...settings.myKinks, tag],
		});
	}
</script>

<p class="text-sm text-muted-foreground">
	{t("added.private.taste.kinksNote")}
</p>
<div
	role="group"
	aria-label={t("added.private.settings.kinks")}
	class="flex flex-wrap gap-2"
>
	{#each settings.tastes as tag (tag)}
		{@const mine = settings.myKinks.includes(tag)}
		<Toggle
			size="lg"
			class="bg-secondary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
			bind:pressed={() => mine, () => toggle(tag)}
		>
			<StarIcon weight={mine ? "fill" : "regular"} />
			<span translate="no">{tag}</span>
		</Toggle>
	{/each}
</div>
<h3 class="text-sm text-muted-foreground">
	{t("added.private.settings.tastes")}
</h3>
<NameListEditor
	names={settings.tastes}
	placeholder={t("added.private.settings.addTag")}
	onChange={(tastes) =>
		onChange({
			tastes,
			myKinks: settings.myKinks.filter((tag) => tastes.includes(tag)),
		})}
/>
