<script lang="ts">
	import MoodPage from "../[moodId]/+page.svelte";

	const { data }: import("./$types").PageProps = $props();
</script>

<MoodPage {data} params={{ moodId: "new" }} />
