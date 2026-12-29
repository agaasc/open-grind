<script lang="ts">
	import { Slider } from "#lib/components/ui/slider/index.ts";
	import type { Crop } from "#lib/details/model.ts";
	import {
		cropSquare,
		MOST_ZOOM,
		settled,
		type Size,
	} from "#lib/details/picture.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		src,
		size,
		crop = $bindable(),
	}: { src: string; size: Size; crop: Crop } = $props();

	/** The circle on the stage, in CSS pixels. */
	const CIRCLE = 250;
	const STEP = 0.03;

	const fingers = new Map<number, { x: number; y: number }>();
	const spread = () => {
		const [one, other] = [...fingers.values()];
		return one && other ? Math.hypot(one.x - other.x, one.y - other.y) : 0;
	};

	function moveBy(dx: number, dy: number) {
		const perPixel = cropSquare(size, crop).side / CIRCLE;
		crop = settled(size, {
			...crop,
			x: crop.x - (dx * perPixel) / size.width,
			y: crop.y - (dy * perPixel) / size.height,
		});
	}

	function onpointerdown(event: PointerEvent) {
		if (!(event.currentTarget instanceof Element)) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
	}

	function onpointermove(event: PointerEvent) {
		const before = fingers.get(event.pointerId);
		if (before === undefined) return;
		const apart = spread();
		fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		moveBy(
			(event.clientX - before.x) / fingers.size,
			(event.clientY - before.y) / fingers.size,
		);
		if (apart > 0)
			crop = settled(size, {
				...crop,
				zoom: (crop.zoom * spread()) / apart,
			});
	}

	const onpointerup = (event: PointerEvent) =>
		void fingers.delete(event.pointerId);

	function onkeydown(event: KeyboardEvent) {
		const by = CIRCLE * STEP;
		const moves: Record<string, [number, number]> = {
			...{ ArrowLeft: [by, 0], ArrowRight: [-by, 0] },
			...{ ArrowUp: [0, by], ArrowDown: [0, -by] },
		};
		const move = moves[event.key];
		if (move === undefined) return;
		event.preventDefault();
		moveBy(...move);
	}

	/** Lays the square of the crop over a box of this many pixels. */
	function laid(box: number): string {
		const { left, top, side } = cropSquare(size, crop);
		const scale = box / side;
		return `width:${size.width * scale}px;height:${size.height * scale}px;left:${-left * scale}px;top:${-top * scale}px`;
	}
</script>

{#snippet preview(box: number, label: string, shape: string)}
	<div class="flex flex-col items-center gap-2 text-sm">
		<span
			class={["relative block overflow-hidden", shape]}
			style:width="{box}px"
			style:height="{box}px"
		>
			<img {src} alt="" class="absolute max-w-none" style={laid(box)} />
		</span>
		<span class="text-muted-foreground">{label}</span>
	</div>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	role="application"
	tabindex="0"
	aria-label={t("added.details.picture.moveHint")}
	data-slot="picture-stage"
	data-vaul-no-drag
	class="relative flex h-80 shrink-0 cursor-grab touch-none items-center justify-center overflow-hidden rounded-3xl bg-black select-none"
	{onpointerdown}
	{onpointermove}
	{onpointerup}
	onpointercancel={onpointerup}
	{onkeydown}
>
	<span
		class="relative block shrink-0"
		style:width="{CIRCLE}px"
		style:height="{CIRCLE}px"
	>
		<img
			{src}
			alt=""
			draggable="false"
			class="pointer-events-none absolute max-w-none"
			style={laid(CIRCLE)}
		/>
		<span
			class="pointer-events-none absolute inset-0 rounded-full border-3 border-white shadow-[0_0_0_600px_rgb(0_0_0/0.55)]"
		></span>
	</span>
</div>
<p class="text-center text-sm text-muted-foreground">
	{t("added.details.picture.moveHint")}
</p>
<div class="px-2" data-vaul-no-drag>
	<Slider
		type="single"
		min={1}
		max={MOST_ZOOM}
		step={0.05}
		thumbLabels={[t("added.details.picture.zoom")]}
		thumbValueTexts={[
			t("added.chatCache.percent", {
				percent: formatInteger(Math.round(crop.zoom * 100)),
			}),
		]}
		bind:value={
			() => crop.zoom,
			(zoom: number) => (crop = settled(size, { ...crop, zoom }))
		}
	/>
</div>
<div class="flex items-end justify-center gap-9">
	{@render preview(92, t("shell.navBar.tabs.browse"), "rounded-xl")}
	{@render preview(62, t("added.albumFeed.chats"), "rounded-full")}
</div>
