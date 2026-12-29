<script lang="ts">
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import ChoiceChips from "./ChoiceChips.svelte";

	/** Chips to choose from, and a way to add one that is missing. */
	let {
		label,
		names,
		selected,
		onToggle,
		onAdd,
	}: {
		label: string;
		names: readonly string[];
		selected: readonly string[];
		onToggle: (name: string) => void;
		/** Offers it from now on, too. */
		onAdd: (name: string) => void;
	} = $props();

	let adding = $state(false);
	let typed = $state("");
	/** What was chosen stays on offer after it was removed elsewhere. */
	const offered = $derived([
		...names,
		...selected.filter((name) => name !== "" && !names.includes(name)),
	]);

	function add() {
		const name = typed.trim();
		if (name === "") return;
		if (!offered.includes(name)) onAdd(name);
		if (!selected.includes(name)) onToggle(name);
		typed = "";
		adding = false;
	}
</script>

<ChoiceChips
	{label}
	options={offered.map((name) => ({ value: name, name }))}
	{selected}
	{onToggle}
/>
{#if adding}
	<form
		class="flex gap-2"
		onsubmit={(event) => {
			event.preventDefault();
			add();
		}}
	>
		<Input
			bind:value={typed}
			aria-label={t("added.private.type.own")}
			placeholder={t("added.private.type.own")}
			maxlength={40}
			autocomplete="off"
		/>
		<Button type="submit" disabled={typed.trim() === ""}>
			{t("added.private.type.add")}
		</Button>
	</form>
{:else}
	<Button variant="ghost" class="self-start" onclick={() => (adding = true)}>
		<PlusIcon weight="bold" />
		{t("added.private.type.own")}
	</Button>
{/if}
