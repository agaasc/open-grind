<script lang="ts">
	import StarIcon from "phosphor-svelte/lib/StarIcon";

	import { Toggle } from "#lib/components/ui/toggle/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		likedTags,
		type PrivateSettings,
	} from "#lib/private-history/model.ts";
	import { DONT_CARE, LIKE, wishOfTag } from "#lib/private-history/words.ts";
	import NameListEditor from "./NameListEditor.svelte";

	let {
		settings,
		onChange,
	}: {
		settings: PrivateSettings;
		onChange: (change: Partial<PrivateSettings>) => void;
	} = $props();

	const liked = $derived(likedTags(settings));

	function toggle(tag: string) {
		onChange({
			wishes: {
				...settings.wishes,
				[wishOfTag(tag)]: liked.includes(tag) ? DONT_CARE : LIKE,
			},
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
		{@const mine = liked.includes(tag)}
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
	onChange={(tastes) => onChange({ tastes })}
/>
