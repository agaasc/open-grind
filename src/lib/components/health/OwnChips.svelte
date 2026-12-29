<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { Toggle } from "#lib/components/ui/toggle/index.ts";
	import { act } from "#lib/health/act.ts";
	import { healthItems, saveHealth } from "#lib/health/health.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import AskDelete from "./AskDelete.svelte";

	const MAX_NAME = 40;
	const HOLD_MS = 550;

	/** Fixed ones and his own, which stay for the next time. */
	let {
		label,
		kind,
		options,
		selected,
		onToggle,
	}: {
		label: string;
		kind: "ownTest" | "ownVaccine";
		options: readonly { value: string; name: string }[];
		selected: readonly string[];
		onToggle: (value: string) => void;
	} = $props();

	const own = $derived(
		healthItems(kind)
			.filter(({ id, hidden }) => !hidden || selected.includes(id))
			.sort((a, b) => a.name.localeCompare(b.name)),
	);
	const all = $derived([
		...options,
		...own.map(({ id, name }) => ({ value: id, name })),
	]);
	let adding = $state(false);
	let typed = $state("");
	/** The one that was held. */
	let held = $state<{ id: string; name: string } | null>(null);
	let asking = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let wasHeld = false;

	function add() {
		const name = typed.trim();
		if (name === "") return;
		typed = "";
		adding = false;
		const same = all.find(
			(one) => one.name.toLowerCase() === name.toLowerCase(),
		);
		if (same !== undefined) {
			if (!selected.includes(same.value)) onToggle(same.value);
			return;
		}
		const id = crypto.randomUUID();
		act(
			saveHealth({ kind, name, hidden: false }, id).then(() =>
				onToggle(id),
			),
		);
	}
	function hold(value: string) {
		wasHeld = false;
		const mine = own.find(({ id }) => id === value);
		if (mine === undefined) return;
		timer = setTimeout(() => {
			wasHeld = true;
			held = mine;
			typed = mine.name;
			adding = false;
		}, HOLD_MS);
	}
	const letGo = () => clearTimeout(timer);
	function rename() {
		const name = typed.trim();
		if (held === null || name === "") return;
		act(saveHealth({ kind, name, hidden: false }, held.id));
		held = null;
		typed = "";
	}
</script>

<div role="group" aria-label={label} class="flex flex-wrap gap-2">
	{#each all as { value, name } (value)}
		<Toggle
			size="lg"
			class="touch-manipulation bg-secondary select-none aria-pressed:bg-primary aria-pressed:text-primary-foreground"
			onpointerdown={() => hold(value)}
			onpointerup={letGo}
			onpointerleave={letGo}
			onpointercancel={letGo}
			oncontextmenu={(event: Event) => event.preventDefault()}
			bind:pressed={
				() => selected.includes(value),
				() => {
					if (!wasHeld) onToggle(value);
					wasHeld = false;
				}
			}
		>
			{name}
		</Toggle>
	{/each}
	<Button
		variant="ghost"
		size="lg"
		class="bg-secondary"
		aria-expanded={adding}
		onclick={() => {
			held = null;
			typed = "";
			adding = !adding;
		}}
	>
		{t("added.health.addOwn")}
	</Button>
</div>
{#if adding || held !== null}
	<form
		class="flex gap-2"
		onsubmit={(event) => {
			event.preventDefault();
			if (held === null) add();
			else rename();
		}}
	>
		<Input
			bind:value={typed}
			aria-label={t(
				kind === "ownTest"
					? "added.health.test.own"
					: "added.health.vaccine.own",
			)}
			placeholder={t(
				kind === "ownTest"
					? "added.health.test.own"
					: "added.health.vaccine.own",
			)}
			maxlength={MAX_NAME}
			autocomplete="off"
		/>
		{#if held !== null}
			<Button
				type="button"
				variant="ghost"
				class="text-destructive"
				onclick={() => (asking = true)}
			>
				{t("added.health.remove")}
			</Button>
		{/if}
		<Button type="submit" disabled={typed.trim() === ""}>
			{t(held === null ? "added.health.add" : "added.health.save")}
		</Button>
	</form>
{/if}
<AskDelete
	bind:open={asking}
	title={t("added.health.test.removeOwn", { name: held?.name ?? "" })}
	onyes={async () => {
		if (held === null) return;
		const { id, name } = held;
		held = null;
		typed = "";
		await saveHealth({ kind, name, hidden: true }, id);
	}}
/>
