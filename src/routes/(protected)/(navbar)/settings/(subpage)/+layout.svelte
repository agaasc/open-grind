<script lang="ts">
	import HoldTitleForPrivate from "#lib/components/private-history/HoldTitleForPrivate.svelte";
	import SubpageScreen from "#lib/components/shared/SubpageScreen.svelte";
	import { SETTINGS, settingsSubpages } from "./subpage-routes";

	let { children }: import("./$types").LayoutProps = $props();
</script>

<HoldTitleForPrivate />
<SubpageScreen routes={settingsSubpages} parent={SETTINGS}>
	{@render children?.()}
</SubpageScreen>
