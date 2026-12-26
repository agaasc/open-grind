<script lang="ts">
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { pushFailures } from "#lib/push/error-copy.ts";
	import { turnOnHelper } from "#lib/push/helper.ts";
	import {
		answeredFastMode,
		asksForFastMode,
	} from "./fast-mode-after-switch";

	let open = $state(false);

	onMount(() => {
		let gone = false;
		void asksForFastMode().then((asks) => {
			if (!gone) open = asks;
		});
		return () => (gone = true);
	});

	function close() {
		open = false;
		answeredFastMode();
	}

	async function turnOn() {
		close();
		try {
			if ((await turnOnHelper()) === "paired")
				toast.success(t("settings.notifications.helper.paired"));
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t(pushFailures.enableFastMode), error });
		}
	}
</script>

<AlertDialog.Root bind:open={() => open, (next) => !next && close()}>
	<AlertDialog.Content data-slot="ask-fast-mode">
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.accounts.fastMode.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.accounts.fastMode.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>
				{t("added.accounts.fastMode.later")}
			</AlertDialog.Cancel>
			<AlertDialog.Action onclick={() => void turnOn()}>
				{t("added.accounts.fastMode.turnOn")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
