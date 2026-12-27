<script lang="ts">
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";

	import { t } from "#lib/i18n/index.ts";

	let { class: className }: { class?: import("svelte/elements").ClassValue } =
		$props();
</script>

<span class={["rounded-full bg-card p-1.5", className]} data-slot="in-vault">
	<VaultIcon weight="fill" class="size-4 text-primary" />
	<span class="sr-only">{t("added.vault.save.kept")}</span>
</span>
