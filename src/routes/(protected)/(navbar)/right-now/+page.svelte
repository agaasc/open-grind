<script lang="ts">
	import type { PageProps } from "./$types";
	import RightNowScreen from "./RightNowScreen.svelte";

	let { data }: PageProps = $props();
</script>

<RightNowScreen ourProfileId={data.ourProfileId} />
