<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import { untrack } from "svelte";

	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { Textarea } from "#lib/components/ui/textarea/index.ts";
	import {
		type Choice,
		type DetailField,
		type DetailValue,
		heightRange,
		weightRange,
	} from "#lib/details/fields.ts";
	import { formatUnitName } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { fold } from "#lib/search/match.ts";
	import { formatFeetInches } from "#lib/util/units.ts";
	import {
		cmToInches,
		inchesToCm,
		kgToPounds,
		poundsToKg,
	} from "#lib/util/units.ts";

	let {
		field,
		choices,
		value,
		ours,
		behind,
		busy,
		onsave,
	}: {
		field: DetailField;
		choices: Choice[];
		/** Ours, or else his. */
		value: DetailValue;
		ours: boolean;
		/** What his profile on Grindr says. */
		behind: string | null;
		busy: boolean;
		/** Null takes ours back. */
		onsave: (value: DetailValue) => void;
	} = $props();

	const imperial = untrack(() => preferencesSnapshot().units === "imperial");
	const { kind } = untrack(() => field);
	const start = untrack(() => value);

	let many = $state.raw<(number | string)[]>(
		Array.isArray(start) ? [...start] : [],
	);
	let typed = $state(untrack(startText));
	let search = $state("");

	function startText(): string {
		if (start === null || Array.isArray(start)) return "";
		if (typeof start === "string") return start;
		if (kind === "weight") {
			const kg = Math.round(start / 100) / 10;
			return String(imperial ? kgToPounds(kg) : kg);
		}
		if (kind === "date") {
			const date = new Date(start);
			const two = (part: number) => String(part).padStart(2, "0");
			return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
		}
		return String(start);
	}

	const between = (
		number: number,
		{ min, max }: { min: number; max: number },
	): number | null => (number >= min && number <= max ? number : null);

	/** What is typed, null when it is nothing that can be saved. */
	const read = $derived.by((): DetailValue => {
		const text = typed.trim();
		if (kind === "text") return text === "" ? null : text;
		if (kind === "date") {
			const [year, month, day] = text.split("-").map(Number);
			return year && month && day
				? new Date(year, month - 1, day).getTime()
				: null;
		}
		const number = Number(text.replace(",", "."));
		if (text === "" || !Number.isFinite(number)) return null;
		if (field.kind === "number") return between(Math.round(number), field);
		if (kind === "height") return between(Math.round(number), heightRange);
		const kg = between(imperial ? poundsToKg(number) : number, weightRange);
		return kg === null ? null : Math.round(kg * 1000);
	});

	/** Feet and inches are chosen, not typed. */
	const rows = $derived<Choice[]>(
		kind === "height" && imperial
			? Array.from(
					{
						length:
							cmToInches(heightRange.max) -
							cmToInches(heightRange.min) +
							1,
					},
					(_, at) => cmToInches(heightRange.min) + at,
				).map((inches) => ({
					value: inches,
					label: formatFeetInches(inches),
				}))
			: choices,
	);
	const chosen = $derived(
		kind === "height" && imperial && typeof start === "number"
			? cmToInches(start)
			: start,
	);
	const listed = $derived(
		search.trim() === ""
			? rows
			: rows.filter(({ label }) =>
					fold(label).includes(fold(search.trim())),
				),
	);
	const picks = $derived(kind === "one" || (kind === "height" && imperial));
	const most = $derived("max" in field && kind === "many" ? field.max : null);
	const unit = $derived(
		kind === "height"
			? formatUnitName("heightCentimeters")
			: kind === "weight"
				? formatUnitName(imperial ? "weightPounds" : "weightKilograms")
				: null,
	);

	function toggle(one: Choice["value"]) {
		if (many.includes(one)) many = many.filter((other) => other !== one);
		else if (most === null || many.length < most) many = [...many, one];
	}

	function pick(one: Choice["value"]) {
		if (typeof one !== "number") return;
		onsave(kind === "height" ? inchesToCm(one) : one);
	}

	const wanted = $derived<DetailValue>(
		kind === "many" ? (many.length === 0 ? null : (many as never)) : read,
	);
</script>

<form
	class="contents"
	onsubmit={(event) => {
		event.preventDefault();
		if (wanted !== null) onsave(wanted);
	}}
>
	<ResponsiveDialog.Body
		class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto py-2"
		drawerClass="px-4"
	>
		<p class="text-center text-sm text-muted-foreground">
			{behind === null
				? t("added.details.notOnGrindr")
				: t("added.details.onGrindr", { value: behind })}
		</p>
		{#if picks || kind === "many"}
			{#if rows.length > 20 && kind === "many"}
				<Input
					type="search"
					autocomplete="off"
					aria-label={t("added.search.title")}
					placeholder={t("added.search.title")}
					bind:value={search}
				/>
			{/if}
			<div
				class="flex flex-col"
				role={picks ? "radiogroup" : "group"}
				aria-label={t(field.label)}
			>
				{#each listed as one (one.value)}
					{@const on = picks
						? one.value === chosen
						: many.includes(one.value)}
					<button
						type="button"
						role={picks ? "radio" : "checkbox"}
						aria-checked={on}
						disabled={busy}
						onclick={() =>
							picks ? pick(one.value) : toggle(one.value)}
						class={[
							"flex min-h-13 w-full items-center gap-3 border-b px-1 text-start last:border-b-0",
							{ "font-semibold text-primary": on },
						]}
					>
						{#if one.icon}
							<one.icon class="size-5 shrink-0" />
						{/if}
						<span class="min-w-0 flex-1">{one.label}</span>
						{#if on}
							<CheckIcon
								weight="bold"
								class="size-5 shrink-0"
								aria-hidden="true"
							/>
						{/if}
					</button>
				{/each}
			</div>
		{:else if kind === "text"}
			<Textarea
				bind:value={typed}
				maxlength={1000}
				aria-label={t(field.label)}
				class="min-h-40"
			/>
		{:else}
			<div class="relative">
				<Input
					type={kind === "date" ? "date" : "text"}
					inputmode={kind === "weight"
						? "decimal"
						: kind === "date"
							? undefined
							: "numeric"}
					autocomplete="off"
					aria-label={t(field.label)}
					class={{
						"pe-12": unit !== null,
						"appearance-none": kind === "date",
					}}
					bind:value={typed}
				/>
				{#if unit !== null}
					<span
						class="pointer-events-none absolute inset-y-0 end-4 flex items-center text-sm text-muted-foreground"
					>
						{unit}
					</span>
				{/if}
			</div>
		{/if}
	</ResponsiveDialog.Body>
	<ResponsiveDialog.Footer>
		{#if !picks}
			<Button type="submit" disabled={busy || wanted === null}>
				{t("added.phones.save")}
			</Button>
		{/if}
		{#if ours}
			<Button
				variant="secondary"
				disabled={busy}
				onclick={() => onsave(null)}
			>
				{t("added.details.remove")}
			</Button>
		{/if}
	</ResponsiveDialog.Footer>
</form>
