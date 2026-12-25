<script lang="ts">
	import { goto } from "$app/navigation";
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import RecoveryCodeDialog from "#lib/components/archive/RecoveryCodeDialog.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import PrivateSettings from "./PrivateSettings.svelte";

	let busy = $state(false);
	let typedCode = $state("");
	let newCode = $state<string | null>(null);
	let wasOpen = $state(false);

	async function run(work: () => Promise<void>) {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			console.error(error);
			toast.error(describePrivateError(error));
		} finally {
			busy = false;
		}
	}

	onMount(() => {
		void run(async () => {
			await privateHistory.check();
			if (privateHistory.phase === "hidden") await privateHistory.show();
		});
	});

	// Hidden from here, by the switch or a shake: nothing may stay on screen.
	$effect(() => {
		if (privateHistory.open) wasOpen = true;
		else if (wasOpen) void goto("/settings/app", { replaceState: true });
	});
</script>

{#snippet message({
	title,
	description,
}: {
	title: string;
	description: string;
})}
	<LockKeyIcon class="size-12 self-center text-primary" />
	<h2 class="text-center text-xl font-semibold">{title}</h2>
	<p class="text-muted-foreground">{description}</p>
{/snippet}

{#if privateHistory.phase === "open"}
	<PrivateSettings showCode={(code) => (newCode = code)} />
{:else if privateHistory.phase === "new"}
	<section class="flex flex-col gap-4 rounded-2xl border p-5">
		{@render message({
			title: t("added.private.intro.title"),
			description: t("added.private.intro.description"),
		})}
		<Button
			size="lg"
			aria-busy={busy}
			onclick={() =>
				run(async () => {
					newCode = await privateHistory.setUp();
				})}
		>
			{t("added.private.intro.start")}
		</Button>
	</section>
{:else if privateHistory.phase === "hidden"}
	<section class="flex flex-col gap-4 rounded-2xl border p-5">
		{@render message({
			title: t("added.private.hidden.title"),
			description: t("added.private.hidden.description"),
		})}
		<Button
			size="lg"
			aria-busy={busy}
			onclick={() => run(() => privateHistory.show())}
		>
			{t("added.private.hidden.show")}
		</Button>
	</section>
{:else if privateHistory.phase === "keyLost"}
	<form
		class="flex flex-col gap-4 rounded-2xl border p-5"
		onsubmit={(event) => {
			event.preventDefault();
			void run(() => privateHistory.recover(typedCode));
		}}
	>
		{@render message({
			title: t("added.private.keyLost.title"),
			description: t("added.private.keyLost.description"),
		})}
		<Input
			bind:value={typedCode}
			aria-label={t("added.private.keyLost.code")}
			placeholder={t("added.private.keyLost.code")}
			autocapitalize="characters"
			autocomplete="off"
			spellcheck={false}
		/>
		<Button
			size="lg"
			type="submit"
			aria-busy={busy}
			disabled={typedCode.trim() === ""}
		>
			{t("added.private.keyLost.open")}
		</Button>
	</form>
{/if}

{#if privateHistory.open}
	<RecoveryCodeDialog
		bind:code={newCode}
		description={t("added.private.code.description")}
		onsaved={() =>
			void privateHistory
				.updateSettings({ codeSavedAt: Date.now() })
				.catch((error: unknown) => console.error(error))}
	/>
{/if}
