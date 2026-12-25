<script lang="ts">
	import XIcon from "phosphor-svelte/lib/XIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { t } from "#lib/i18n/index.ts";

	const MAX_LENGTH = 40;

	let {
		names,
		placeholder,
		onChange,
	}: {
		names: readonly string[];
		placeholder: string;
		onChange: (names: string[]) => void;
	} = $props();

	let added = $state("");

	function add(event: SubmitEvent) {
		event.preventDefault();
		const name = added.trim();
		if (name === "") return;
		added = "";
		if (!names.includes(name)) onChange([...names, name]);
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
