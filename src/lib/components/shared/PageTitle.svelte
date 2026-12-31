<script lang="ts">
	import { t } from "#lib/i18n/index.ts";
	import { isMyMeets } from "#lib/mymeets/here.ts";

	let { page }: { page: string } = $props();
</script>

<svelte:head>
	<title>
		{isMyMeets ? `${page}, MyMeets` : t("shell.documentTitle", { page })}
	</title>
</svelte:head>
