<script lang="ts">
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { act } from "#lib/health/act.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		open = $bindable(),
		title,
		text,
		onyes,
	}: {
		open: boolean;
		title: string;
		text?: string;
		onyes: () => Promise<unknown>;
	} = $props();
</script>

<AlertDialog.Root bind:open>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{title}</AlertDialog.Title>
			{#if text}
				<AlertDialog.Description>{text}</AlertDialog.Description>
			{/if}
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel size="lg" data-autofocus>
				{t("added.health.keep")}
			</AlertDialog.Cancel>
			<AlertDialog.Action
				variant="destructive"
				size="lg"
				onclick={() => {
					open = false;
					act(onyes());
				}}
			>
				{t("added.health.remove")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
