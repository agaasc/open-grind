<script lang="ts">
	import VaultGate from "#lib/components/vault/VaultGate.svelte";
	import VaultGroupView from "./VaultGroupView.svelte";

	const { params }: import("./$types").PageProps = $props();
</script>

<VaultGate>
	{#key params.groupId}
		<VaultGroupView groupId={params.groupId} />
	{/key}
</VaultGate>
