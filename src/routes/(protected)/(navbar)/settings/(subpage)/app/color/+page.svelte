<script lang="ts">
	import StarIcon from "phosphor-svelte/lib/StarIcon";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		preferencesLoaded,
		preferencesSnapshot,
		setPreferences,
	} from "#lib/app-data/preferences.svelte.ts";
	import {
		accentPresets,
		applyAccent,
		type Hsl,
		ORIGINAL_ACCENT,
		toHex,
		toHsl,
		visibleAccent,
	} from "#lib/appearance/accent.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import ColorSlider from "./ColorSlider.svelte";

	const saved = $derived(preferencesSnapshot().accentColor);
	/** Where the sliders are while they move. A color alone would lose the hue of a gray. */
	let sliders = $state.raw<Hsl | null>(null);
	const hsl = $derived(
		sliders ?? (saved === null ? ORIGINAL_ACCENT : toHsl(saved)),
	);
	const color = $derived(visibleAccent(toHex(hsl)));

	async function save(accentColor: string | null) {
		applyAccent(accentColor);
		try {
			await setPreferences({ accentColor });
		} catch (error) {
			applyAccent(preferencesSnapshot().accentColor);
			sliders = null;
			showErrorToast({
				label: t("settings.setting.errors.saveFailed"),
				error,
			});
		}
	}

	function choose(accentColor: string | null) {
		sliders = null;
		void save(accentColor);
	}

	function move(part: Partial<Hsl>) {
		sliders = { ...hsl, ...part };
		applyAccent(toHex(sliders));
	}

	const settle = () => void save(toHex(hsl));

	const fullColor = $derived(
		toHex({ hue: hsl.hue, saturation: 100, lightness: 50 }),
	);
	const noColor = $derived(
		toHex({ hue: hsl.hue, saturation: 0, lightness: 55 }),
	);
</script>

{#snippet swatch({
	name,
	background,
	value,
}: {
	name: string;
	background: string;
	value: string | null;
})}
	<button
		type="button"
		aria-label={name}
		aria-pressed={saved === value}
		onclick={() => choose(value)}
		class="grid size-14 place-items-center rounded-full border-3 border-transparent aria-pressed:border-foreground"
	>
		<span class="size-11 rounded-full" style:background></span>
	</button>
{/snippet}

<fieldset class="contents" disabled={!preferencesLoaded()}>
	<section
		aria-label={t("added.accent.preview")}
		class="flex flex-col gap-3 rounded-2xl bg-card p-4"
	>
		<div class="flex items-center justify-between">
			<h2 class="font-semibold">{t("added.accent.preview")}</h2>
			<StarIcon weight="fill" class="size-6 text-favorite" />
		</div>
		<div class="flex flex-col gap-2 text-black" aria-hidden="true">
			<span
				class="self-start rounded-xl rounded-es-none bg-message-bubble-in px-3 py-2"
				>{t("added.accent.sampleReply")}</span
			>
			<span
				class="self-end rounded-xl rounded-ee-none bg-message-bubble-out px-3 py-2"
				>{t("added.accent.sampleMessage")}</span
			>
		</div>
		<div
			aria-hidden="true"
			class="rounded-full bg-primary p-3 text-center font-medium text-primary-foreground"
		>
			{t("added.accent.sampleButton")}
		</div>
	</section>
	<div
		role="group"
		aria-label={t("added.accent.presets")}
		class="grid grid-cols-5 justify-items-center gap-y-2"
	>
		{@render swatch({
			name: t("added.accent.original"),
			background: toHex(ORIGINAL_ACCENT),
			value: null,
		})}
		{#each accentPresets as { id, color } (id)}
			{@render swatch({
				name: t(`added.accent.colors.${id}`),
				background: color,
				value: color,
			})}
		{/each}
	</div>
	<ColorSlider
		label={t("added.accent.hue")}
		value={hsl.hue}
		max={359}
		background="linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)"
		onMove={(hue) => move({ hue })}
		onSettle={settle}
	/>
	<ColorSlider
		label={t("added.accent.strength")}
		value={hsl.saturation}
		max={100}
		background="linear-gradient(90deg, {noColor}, {fullColor})"
		onMove={(saturation) => move({ saturation })}
		onSettle={settle}
	/>
	<ColorSlider
		label={t("added.accent.brightness")}
		value={hsl.lightness}
		min={25}
		max={90}
		background="linear-gradient(90deg, #222, {fullColor}, #fff)"
		onMove={(lightness) => move({ lightness })}
		onSettle={settle}
	/>
	<div
		class="flex items-center justify-between rounded-2xl border px-4 py-3 text-sm"
	>
		<span class="text-muted-foreground">{t("added.accent.code")}</span>
		<span class="font-mono font-medium select-text" translate="no"
			>{color.toUpperCase()}</span
		>
	</div>
	<p class="px-4 text-sm text-muted-foreground">{t("added.accent.hint")}</p>
	<Button
		size="lg"
		variant="secondary"
		disabled={saved === null}
		onclick={() => choose(null)}
	>
		{t("added.accent.reset")}
	</Button>
</fieldset>
