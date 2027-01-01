<script lang="ts">
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { meaningOf } from "#lib/private-history/words.ts";

	const MAX_LENGTH = 40;

	let {
		names,
		others = [],
		placeholder,
		onChange,
	}: {
		names: readonly string[];
		/** In another list already. */
		others?: readonly string[];
		placeholder: string;
		onChange: (names: string[]) => void;
	} = $props();

	let added = $state("");

	function add(event: SubmitEvent) {
		event.preventDefault();
		const name = added.trim();
		if (name === "") return;
		added = "";
		const known = [...names, ...others].find(
			(one) => meaningOf(one) === meaningOf(name),
		);
		if (known === undefined) onChange([...names, name]);
		else toast(t("added.private.settings.already", { name: known }));
	}
</script>

<div class="flex flex-wrap gap-2">
	{#each names as name (name)}
		<Button
			variant="secondary"
			aria-label={t("added.private.settings.remove", { name })}
			onclick={() => onChange(names.filter((other) => other !== name))}
		>
			<span translate="no">{name}</span>
			<XIcon weight="bold" />
		</Button>
	{/each}
</div>
<form class="flex gap-2" onsubmit={add}>
	<Input
		bind:value={added}
		maxlength={MAX_LENGTH}
		{placeholder}
		aria-label={placeholder}
	/>
	<Button type="submit" variant="secondary" disabled={added.trim() === ""}>
		{t("added.private.settings.add")}
	</Button>
</form>
