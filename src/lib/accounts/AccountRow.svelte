<script lang="ts">
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { t } from "#lib/i18n/index.ts";

	let {
		profileId,
		name,
		photo,
		detail,
		actions,
		highlighted = false,
	}: {
		profileId: number;
		name: string | null;
		photo: string | null;
		detail: string;
		actions?: import("svelte").Snippet;
		highlighted?: boolean;
	} = $props();
</script>

<div
	data-slot="account"
	class={[
		"flex items-center gap-3 rounded-2xl border p-3",
		{ "border-primary/50 bg-primary/5": highlighted },
	]}
>
	<UserAvatar
		mediaHash={photo}
		own
		class="size-14 shrink-0 *:rounded-xl"
		size="lg"
	/>
	<div class="flex min-w-0 flex-1 flex-col">
		<span class="truncate font-semibold" translate="no">
			{name ?? t("added.accounts.unnamed", { id: String(profileId) })}
		</span>
		<span class="truncate text-sm text-muted-foreground">{detail}</span>
	</div>
	{@render actions?.()}
</div>
