<script lang="ts">
	import { toast } from "svelte-sonner";

	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import QrCode from "./QrCode.svelte";

	let {
		code = $bindable(),
		description,
		onsaved,
	}: {
		code: string | null;
		description: string;
		onsaved: () => void;
	} = $props();

	const QR_SHOWN_MS = 120_000;
	let qrShown = $state(false);

	// A code left on the screen could be photographed.
	$effect(() => {
		if (!qrShown) return;
		const hide = () => (qrShown = false);
		const timer = setTimeout(hide, QR_SHOWN_MS);
		document.addEventListener("visibilitychange", hide);
		return () => {
			clearTimeout(timer);
			document.removeEventListener("visibilitychange", hide);
		};
	});

	async function copy() {
		if (code === null) return;
		try {
			await navigator.clipboard.writeText(code);
			toast.success(t("added.private.code.copied"));
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.failed"));
		}
	}

	function saved() {
		code = null;
		qrShown = false;
		onsaved();
	}
</script>

<AlertDialog.Root open={code !== null}>
	<AlertDialog.Content
		escapeKeydownBehavior="ignore"
		data-slot="recovery-code"
	>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.private.code.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{description}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<p
			class="grid grid-cols-3 gap-3 rounded-2xl border p-4 text-center font-mono text-lg font-semibold select-text"
			translate="no"
		>
			{#each (code ?? "").split("-") as group, index (index)}
				<span>{group}</span>
			{/each}
		</p>
		{#if qrShown && code !== null}
			<div class="mx-auto w-48">
				<QrCode text={code} label={t("added.archive.sync.qr")} />
			</div>
			<p class="text-center text-sm text-muted-foreground">
				{t("added.archive.sync.qrWarning")}
			</p>
		{:else}
			<Button variant="ghost" onclick={() => (qrShown = true)}>
				{t("added.archive.backup.showQr")}
			</Button>
		{/if}
		<AlertDialog.Footer>
			<Button size="lg" variant="secondary" onclick={copy}>
				{t("added.private.code.copy")}
			</Button>
			<Button size="lg" onclick={saved}>
				{t("added.private.code.saved")}
			</Button>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
