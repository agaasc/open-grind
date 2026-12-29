<script lang="ts">
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { meetsLock } from "#lib/meets/meets.svelte.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let { onsetup }: { onsetup: (code: string) => void } = $props();

	let busy = $state(false);
	let code = $state("");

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
		privateHistory.check().catch((error: unknown) => console.error(error));
	});

	const setUp = () =>
		run(async () => {
			const recovery = await privateHistory.setUp();
			meetsLock.alreadyAsked();
			onsetup(recovery);
		});
	const recover = () =>
		run(async () => {
			await privateHistory.recover(code);
			meetsLock.alreadyAsked();
		});
</script>

<section
	data-slot="meets-locked"
	class="m-auto flex w-full max-w-80 flex-col items-center gap-5 py-10 text-center"
>
	<LockKeyIcon class="size-14 text-muted-foreground" />
	{#if privateHistory.phase === "new"}
		<h2 class="text-xl font-semibold">{t("added.private.intro.title")}</h2>
		<p class="text-muted-foreground">
			{t("added.private.intro.description")}
		</p>
		<Button size="lg" class="w-full" aria-busy={busy} onclick={setUp}>
			{t("added.private.intro.start")}
		</Button>
	{:else if privateHistory.phase === "keyLost"}
		<h2 class="text-xl font-semibold">
			{t("added.private.keyLost.title")}
		</h2>
		<p class="text-muted-foreground">
			{t("added.private.keyLost.description")}
		</p>
		<form
			class="flex w-full flex-col gap-3"
			onsubmit={(event) => {
				event.preventDefault();
				void recover();
			}}
		>
			<Input
				bind:value={code}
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
				disabled={code.trim() === ""}
			>
				{t("added.private.keyLost.open")}
			</Button>
		</form>
	{:else if privateHistory.phase !== "unavailable"}
		<h2 class="text-xl font-semibold">{t("added.meets.locked.title")}</h2>
		<Button
			size="lg"
			class="w-full"
			aria-busy={busy || meetsLock.asking}
			onclick={() => run(() => meetsLock.unlock())}
		>
			{t("added.meets.locked.unlock")}
		</Button>
	{/if}
</section>
