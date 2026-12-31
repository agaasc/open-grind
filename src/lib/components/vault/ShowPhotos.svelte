<script lang="ts">
	import { Switch } from "#lib/components/ui/switch/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { photoLook } from "#lib/vault/look.svelte.ts";
	import { cn } from "#lib/util/utils.ts";

	/** Off without a word, on only after Face ID or the passcode. */
	let { class: className }: { class?: string } = $props();
</script>

<label
	data-slot="show-photos"
	class={cn(
		"flex min-h-11 shrink-0 items-center gap-2.5 text-sm font-medium",
		className,
	)}
>
	{t("added.vault.show")}
	<Switch
		bind:checked={
			() => photoLook.clear,
			(clear) => {
				if (clear) void photoLook.show();
				else photoLook.blur();
			}
		}
	/>
</label>
