<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import CloudIcon from "phosphor-svelte/lib/CloudIcon";
	import QrCodeIcon from "phosphor-svelte/lib/QrCodeIcon";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { sharedFolder } from "#lib/archive/sync.svelte.ts";
	import CodeField from "#lib/components/archive/CodeField.svelte";
	import RecoveryCodeDialog from "#lib/components/archive/RecoveryCodeDialog.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { neighbours } from "#lib/mymeets/neighbours.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { handedCode } from "./links.svelte";
	import { appLock } from "./lock.svelte";
	import Mark from "./Mark.svelte";

	let busy = $state(false);
	let typing = $state(false);
	let typed = $state("");
	let fromOpenGrind = $state(false);
	let newCode = $state<string | null>(null);

	onMount(() => {
		neighbours.isHere("opengrind").then(
			(here) => (fromOpenGrind = here),
			() => undefined,
		);
	});

	async function run(work: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			console.error(error);
			toast.error(describeArchiveError(error));
		} finally {
			busy = false;
		}
	}

	const choose = () => run(() => sharedFolder.choose());
	const join = (code: string) =>
		run(async () => {
			if (sharedFolder.needsCode) await sharedFolder.join(code);
			else await privateHistory.recover(code);
			await privateHistory.check();
			await appLock.unlock();
			void sharedFolder.sync();
		});
	const setUp = () =>
		run(async () => {
			newCode = await privateHistory.setUp();
		});

	// Open Grind opened this app again and brought it.
	$effect(() => {
		const code = handedCode.value;
		if (code === null || busy) return;
		handedCode.value = null;
		void join(code);
	});

	const needsCode = $derived(
		sharedFolder.needsCode || privateHistory.phase === "keyLost",
	);
</script>

<main
	data-slot="mymeets-start"
	class="fixed inset-0 flex flex-col gap-3 overflow-y-auto bg-background px-4 pt-[calc(var(--safe-area-top)+1rem)] pb-[calc(var(--safe-area-bottom)+1.5rem)]"
>
	<div class="flex flex-1 flex-col items-center justify-center gap-4.5 py-10">
		<Mark class="size-26" />
		<h1 class="text-3xl font-semibold" translate="no">MyMeets</h1>
	</div>
	<div class="mx-auto flex w-full max-w-120 flex-col gap-3">
		{#if sharedFolder.folder !== null}
			<div
				class="flex min-h-16 items-center gap-3 rounded-3xl bg-card px-4 font-semibold"
				role="status"
			>
				<CheckIcon
					weight="bold"
					class="size-5.5 shrink-0 text-green-300"
				/>
				{t("added.mymeets.start.chosen")}
			</div>
		{:else}
			<Button size="lg" aria-busy={busy} onclick={choose}>
				<CloudIcon weight="bold" />
				{t("added.mymeets.start.choose")}
			</Button>
		{/if}
		{#if needsCode}
			{#if fromOpenGrind}
				<Button
					size="lg"
					aria-busy={busy}
					onclick={() => run(() => neighbours.askForCode())}
				>
					{t("added.mymeets.start.fromOpenGrind")}
				</Button>
			{/if}
			{#if typing}
				<form
					class="flex flex-col gap-3"
					onsubmit={(event) => {
						event.preventDefault();
						void join(typed);
					}}
				>
					<CodeField bind:value={typed} disabled={busy} />
					<Button
						type="submit"
						size="lg"
						aria-busy={busy}
						disabled={typed.trim() === ""}
					>
						{t("added.private.keyLost.open")}
					</Button>
				</form>
			{:else}
				<Button
					size="lg"
					variant="secondary"
					onclick={() => (typing = true)}
				>
					<QrCodeIcon weight="bold" />
					{t("added.mymeets.start.type")}
				</Button>
			{/if}
		{:else if privateHistory.phase === "new"}
			<Button
				size="lg"
				variant={sharedFolder.folder === null ? "secondary" : "default"}
				aria-busy={busy}
				onclick={setUp}
			>
				{t(
					sharedFolder.folder === null
						? "added.mymeets.start.alone"
						: "added.mymeets.start.begin",
				)}
			</Button>
		{/if}
	</div>
</main>
<RecoveryCodeDialog
	bind:code={
		() => newCode,
		(code) => {
			newCode = code;
			if (code === null) void run(() => appLock.opened());
		}
	}
	description={t("added.private.code.description")}
	onsaved={() =>
		void privateHistory
			.updateSettings({ codeSavedAt: Date.now() })
			.catch((error: unknown) => console.error(error))}
/>
