<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { Textarea } from "#lib/components/ui/textarea/index.ts";
	import { isMobilePlatform } from "#lib/platform/os.ts";

	let {
		value = $bindable(),
		ref = $bindable(null),
		onEscape,
		placeholder,
		padding,
		filled = true,
		disabled,
		onkeydown,
		...props
	}: import("svelte").ComponentProps<typeof Textarea> & {
		padding: string;
		filled?: boolean;
		onEscape?: () => void;
	} = $props();

	const isMobile = isMobilePlatform();

	// https://bugs.webkit.org/show_bug.cgi?id=165004
	function isCompositionKeydown(event: KeyboardEvent): boolean {
		return event.isComposing || event.keyCode === 229;
	}

	// An on-screen keyboard's return key starts a new line, so only a key press
	// from a physical keyboard sends on a touch device. Those carry a key code
	// ("Enter"); the on-screen keyboard's presses have none.
	function sendsOnEnter(event: KeyboardEvent): boolean {
		if (!isMobile) return true;
		if (!extra("enter")) return false;
		return event.code === "Enter" || event.code === "NumpadEnter";
	}
</script>

<Textarea
	{...props}
	{placeholder}
	class={[
		"h-fit! max-h-33 min-h-11 shrink-0 rounded-composer py-2.75 leading-[calc(1.25rem*var(--text-scale,1))] placeholder:truncate placeholder-shown:truncate",
		padding,
		{ "bg-transparent": !filled },
	]}
	enterkeyhint={isMobile ? "enter" : "send"}
	onkeydown={(
		event: KeyboardEvent & {
			currentTarget: EventTarget & HTMLTextAreaElement;
		},
	) => {
		onkeydown?.(event);
		if (event.key === "Escape" && onEscape) {
			event.preventDefault();
			onEscape();
			return;
		}
		if (
			event.key === "Enter" &&
			!event.shiftKey &&
			!(extra("enter") && isCompositionKeydown(event)) &&
			sendsOnEnter(event)
		) {
			event.preventDefault();
			event.currentTarget.form?.requestSubmit();
		}
	}}
	bind:value
	bind:ref
	{disabled}
/>
