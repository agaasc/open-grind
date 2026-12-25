<script lang="ts">
	import { t } from "#lib/i18n/index.ts";
	import { bodyNames } from "#lib/private-history/describe.ts";
	import {
		type Body,
		cockShapes,
		cockSizes,
		cockThicknesses,
		looks,
	} from "#lib/private-history/model.ts";
	import ChoiceChips from "./ChoiceChips.svelte";

	let { body, onChange }: { body: Body; onChange: (body: Body) => void } =
		$props();

	/** The chosen one again takes the choice back. */
	function choose<Part extends keyof Body>(part: Part, value: Body[Part]) {
		onChange({ ...body, [part]: body[part] === value ? null : value });
	}
</script>

{#snippet row(title: string, chips: import("svelte").Snippet)}
	<div class="flex flex-col gap-2">
		<h4 class="px-1 text-sm text-muted-foreground">{title}</h4>
		{@render chips()}
	</div>
{/snippet}

<section class="flex flex-col gap-4" data-slot="private-body">
	<h3 class="font-semibold">{t("added.private.body.title")}</h3>
	{#snippet sizes()}
		<ChoiceChips
			label={t("added.private.body.size")}
			options={cockSizes.map((value) => ({
				value,
				name: t(bodyNames.size[value]),
			}))}
			selected={body.size === null ? [] : [body.size]}
			onToggle={(value) => choose("size", value)}
		/>
	{/snippet}
	{@render row(t("added.private.body.size"), sizes)}
	{#snippet shapes()}
		<ChoiceChips
			label={t("added.private.body.shape")}
			options={cockShapes.map((value) => ({
				value,
				name: t(bodyNames.shape[value]),
			}))}
			selected={body.shape === null ? [] : [body.shape]}
			onToggle={(value) => choose("shape", value)}
		/>
	{/snippet}
	{@render row(t("added.private.body.shape"), shapes)}
	{#snippet thicknesses()}
		<ChoiceChips
			label={t("added.private.body.thickness")}
			options={cockThicknesses.map((value) => ({
				value,
				name: t(bodyNames.thickness[value]),
			}))}
			selected={body.thickness === null ? [] : [body.thickness]}
			onToggle={(value) => choose("thickness", value)}
		/>
	{/snippet}
	{@render row(t("added.private.body.thickness"), thicknesses)}
	{#snippet look()}
		<ChoiceChips
			label={t("added.private.body.looks")}
			options={looks.map((value) => ({
				value,
				name: t(bodyNames.looks[value]),
			}))}
			selected={body.looks === null ? [] : [body.looks]}
			onToggle={(value) => choose("looks", value)}
		/>
	{/snippet}
	{@render row(t("added.private.body.looks"), look)}
</section>
