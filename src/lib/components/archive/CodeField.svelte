<script lang="ts">
	import QrCodeIcon from "phosphor-svelte/lib/QrCodeIcon";
	import { toast } from "svelte-sonner";

	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { nativeArchive } from "#lib/archive/native.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		value = $bindable(),
		disabled = false,
	}: { value: string; disabled?: boolean } = $props();

	let scanning = $state(false);

	async function scan() {
		scanning = true;
		try {
			value = (await nativeArchive.scan()) ?? value;
		} catch (error) {
			console.error(error);
			toast.error(describeArchiveError(error));
		} finally {
			scanning = false;
		}
	}
</script>

<div class="flex gap-2">
	<Input
		bind:value
		class="min-w-0 flex-1"
		aria-label={t("added.archive.restore.code")}
		placeholder={t("added.archive.restore.code")}
		autocapitalize="characters"
		autocomplete="off"
		spellcheck={false}
	/>
	<Button
		type="button"
		variant="secondary"
		size="icon-lg"
		aria-label={t("added.archive.sync.scan")}
		disabled={disabled || scanning}
		onclick={scan}
	>
		<QrCodeIcon weight="bold" />
	</Button>
</div>
