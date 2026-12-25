<script lang="ts">
	import { toast } from "svelte-sonner";

	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let { code = $bindable() }: { code: string | null } = $props();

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
		privateHistory
			.updateSettings({ codeSavedAt: Date.now() })
			.catch((error: unknown) => console.error(error));
	}
</script>

<AlertDialog.Root open={code !== null && privateHistory.open}>
	<AlertDialog.Content
		escapeKeydownBehavior="ignore"
		data-slot="recovery-code"
	>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.private.code.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.private.code.description")}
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
