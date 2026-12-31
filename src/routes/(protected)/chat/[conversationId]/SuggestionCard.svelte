<script lang="ts">
	import XIcon from "phosphor-svelte/lib/XIcon";
	import type { Snippet } from "svelte";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		label,
		title,
		onclose,
		children,
	}: {
		label: string;
		title: string;
		onclose: () => void;
		children: Snippet;
	} = $props();
</script>

<section
	aria-label={label}
	data-slot="chat-suggestions"
	class="pointer-events-auto flex flex-col gap-3 rounded-3xl border border-border bg-popover py-3 ps-4 pe-2 shadow-lg"
>
	<div class="flex items-center gap-2">
		<h2 class="min-w-0 flex-1 font-semibold">{title}</h2>
		<Button
			variant="ghost"
			size="icon"
			class="-my-2"
			aria-label={t("added.chatDetails.card.notNow")}
			onclick={onclose}
		>
			<XIcon />
		</Button>
	</div>
	<div class="flex flex-col gap-3 pe-2">{@render children()}</div>
</section>
