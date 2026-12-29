<script lang="ts">
	import RecoveryCodeDialog from "#lib/components/archive/RecoveryCodeDialog.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import RequireOpen from "../../history/RequireOpen.svelte";
	import PrivateSettings from "./PrivateSettings.svelte";

	let code = $state<string | null>(null);
</script>

<RequireOpen>
	<PrivateSettings showCode={(shown) => (code = shown)} />
	<RecoveryCodeDialog
		bind:code
		description={t("added.private.code.description")}
		onsaved={() =>
			void privateHistory
				.updateSettings({ codeSavedAt: Date.now() })
				.catch((error: unknown) => console.error(error))}
	/>
</RequireOpen>
