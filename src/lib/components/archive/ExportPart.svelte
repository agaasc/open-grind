<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { archive } from "#lib/archive/archive.svelte.ts";
	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { counts, exportPart } from "#lib/archive/export-part.ts";
	import { nativeArchive } from "#lib/archive/native.ts";
	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { healthLock } from "#lib/health/health.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { whileWorking } from "#lib/keep-alive/keep-alive.svelte.ts";
	import { meetsLock } from "#lib/meets/meets.svelte.ts";
	import RecoveryCodeDialog from "./RecoveryCodeDialog.svelte";

	let meets = $state(true);
	let health = $state(false);
	let media = $state(false);
	let busy = $state(false);
	let code = $state<string | null>(null);
	let size = $state<number | null>(null);

	onMount(() => {
		archive.sizes().then(
			({ vault }) => (size = vault),
			(error: unknown) => console.error(error),
		);
	});

	const counted = $derived(counts());
	const joined = (...parts: string[]) => parts.join(", ");

	async function start() {
		if (busy) return;
		busy = true;
		try {
			if (meets && !meetsLock.open) await meetsLock.unlock();
			if (health && !healthLock.open) await healthLock.unlock();
			const first = await whileWorking("added.keepAlive.backup", () =>
				exportPart({ meets, health, media }),
			);
			if (first === null) return;
			toast.success(t("added.archive.backup.exported"));
			if (first) code = await nativeArchive.code();
		} catch (error) {
			console.error(error);
			toast.error(describeArchiveError(error));
		} finally {
			busy = false;
		}
	}
</script>

{#snippet choice({
	name,
	about,
	on,
	toggle,
	disabled = false,
}: {
	name: string;
	about: string;
	on: boolean;
	toggle: () => void;
	disabled?: boolean;
})}
	<button
		type="button"
		aria-pressed={on}
		disabled={disabled || busy}
		onclick={toggle}
		class={[
			"flex min-h-19 items-center gap-3 rounded-3xl border-2 bg-card px-4 py-3 text-start disabled:opacity-50",
			on ? "border-primary" : "border-transparent",
		]}
	>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="font-semibold">{name}</span>
			{#if about !== ""}
				<span class="text-sm text-muted-foreground">{about}</span>
			{/if}
		</span>
		{#if on}
			<CheckIcon weight="bold" class="size-6 shrink-0 text-primary" />
		{/if}
	</button>
{/snippet}

<div class="flex flex-1 flex-col gap-3" data-slot="export">
	{@render choice({
		name: t("added.meets.tab"),
		about: meetsLock.open
			? joined(
					t("added.mymeets.export.people", { count: counted.people }),
					t("added.private.people.meetings", {
						count: counted.meets,
					}),
				)
			: "",
		on: meets,
		toggle: () => (meets = !meets),
	})}
	{@render choice({
		name: t("added.health.tab"),
		about: healthLock.open
			? joined(
					t("added.mymeets.export.medicines", {
						count: counted.medicines,
					}),
					t("added.mymeets.export.tests", { count: counted.tests }),
				)
			: "",
		on: health,
		toggle: () => (health = !health),
	})}
	{@render choice({
		name: t("added.mymeets.export.media"),
		about: size === null ? "" : describeCacheSize(size),
		on: media && meets,
		toggle: () => (media = !media),
		disabled: !meets,
	})}
	<span class="flex-1"></span>
	<p
		class="flex items-center justify-center gap-2 text-sm text-muted-foreground"
	>
		<LockKeyIcon class="size-4.5" />
		{t("added.mymeets.export.sealed")}
	</p>
	<Button
		size="lg"
		aria-busy={busy}
		disabled={busy || (!meets && !health)}
		onclick={start}
	>
		{#if busy}<Spinner />{/if}
		{t("added.mymeets.export.title")}
	</Button>
</div>
<RecoveryCodeDialog
	bind:code
	description={t("added.archive.code.description")}
	onsaved={() => undefined}
/>
