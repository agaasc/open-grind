<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		preferencesLoaded,
		preferencesSnapshot,
		setPreferences,
	} from "#lib/app-data/preferences.svelte.ts";
	import {
		type Addition,
		addSuggestions,
		readingAll,
		suggestionsFor,
	} from "#lib/chat-details/chat-details.svelte.ts";
	import SuggestionSheet from "#lib/components/chat-details/SuggestionSheet.svelte";
	import SuggestionWords from "#lib/components/chat-details/SuggestionWords.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";

	let { data }: { data: { ourProfileId: number } } = $props();

	function read(anew = false) {
		readingAll
			.start(data.ourProfileId, { anew })
			.catch((error: unknown) => {
				console.error(error);
				showErrorToast({
					label: t("added.chatDetails.readFailed"),
					error,
				});
			});
	}

	onMount(() => {
		if (readingAll.total === 0) read();
	});

	const { done, total, running } = $derived(readingAll);
	const finished = $derived(!running && done >= total);
	const percent = $derived(
		formatInteger(total === 0 ? 0 : Math.floor((100 * done) / total)),
	);
	const counts = $derived({
		done: formatInteger(done),
		total: formatInteger(total),
	});
	const people = $derived<Addition[]>(
		readingAll.people.flatMap(({ owner, theirs, telling }) => {
			const suggestions = suggestionsFor(
				owner.profileId,
				theirs,
				telling,
			).filter(({ instead }) => instead === null);
			return suggestions.length === 0
				? []
				: [{ owner, theirs, suggestions }];
		}),
	);
	/** Health stays for a look at each. */
	const plain = $derived(
		people.flatMap((one) => {
			const suggestions = one.suggestions.filter(({ health }) => !health);
			return suggestions.length === 0 ? [] : [{ ...one, suggestions }];
		}),
	);
	const plainOf = (profileId: number) =>
		plain.find(({ owner }) => owner.profileId === profileId);

	let busy = $state(false);
	let chosen = $state<number | null>(null);
	const choosing = $derived(
		people.find(({ owner }) => owner.profileId === chosen) ?? null,
	);

	async function add(list: Addition[]) {
		if (busy) return;
		busy = true;
		try {
			await addSuggestions(list);
			toast.success(
				t("added.chatDetails.savedCount", { count: list.length }),
			);
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: t("added.chatDetails.saveFailed"),
				error,
			});
		} finally {
			busy = false;
		}
	}
</script>

<SwitchField
	title={t("added.chatDetails.page.suggest")}
	description={t("added.chatDetails.page.suggestNote")}
	disabled={!preferencesLoaded()}
	bind:checked={
		() => preferencesSnapshot().chatDetailsOffered,
		(checked: boolean) =>
			void setPreferences({ chatDetailsOffered: checked }).catch(
				console.error,
			)
	}
/>

<section
	aria-label={t("added.chatDetails.page.reading")}
	class="flex flex-col gap-3 rounded-xl border p-4"
>
	{#if !finished}
		<div class="flex items-baseline gap-2">
			<span class="flex-1 font-medium">
				{t("added.chatDetails.page.reading")}
			</span>
			<span class="font-semibold text-primary">
				{t("added.chatCache.percent", { percent })}
			</span>
		</div>
		<Progress
			value={done}
			max={Math.max(1, total)}
			aria-label={t("added.chatDetails.page.reading")}
		/>
	{/if}
	<div class="flex items-center gap-3">
		<span class="flex-1 text-sm text-muted-foreground">
			{finished
				? t("added.chatDetails.page.finished", { total: counts.total })
				: running
					? t("added.chatDetails.page.count", counts)
					: t("added.chatDetails.page.stopped", counts)}
		</span>
		<Button
			variant="secondary"
			onclick={() => (running ? readingAll.stop() : read(finished))}
		>
			{running
				? t("added.chatDetails.page.stop")
				: finished
					? t("added.chatDetails.page.again")
					: t("added.chatDetails.page.goOn")}
		</Button>
	</div>
</section>

{#if people.length > 0}
	<div class="flex items-center gap-2.5">
		<h2 class="flex-1 text-lg font-semibold">
			{t("added.chatDetails.page.people", { count: people.length })}
		</h2>
		<Button
			disabled={busy || plain.length === 0}
			onclick={() => void add(plain)}
		>
			{t("added.chatDetails.page.addAll")}
		</Button>
	</div>
	<ul class="flex flex-col gap-2">
		{#each people as { owner, suggestions } (owner.profileId)}
			{@const { profileId, photo } = owner}
			{@const name =
				nameFor(profileId, owner.name) ?? t("added.chatDetails.noName")}
			{@const his = plainOf(profileId)}
			<li
				class="flex items-center rounded-3xl bg-muted/60 pe-3 [contain-intrinsic-size:auto_5rem] [content-visibility:auto]"
			>
				<button
					type="button"
					aria-label={t("added.chatDetails.page.show", { name })}
					onclick={() => (chosen = profileId)}
					class="flex min-h-19 min-w-0 flex-1 items-center gap-3 p-3.5 text-start"
				>
					<UserAvatar
						mediaHash={photo}
						{profileId}
						class="size-12 shrink-0 overflow-hidden rounded-full"
					/>
					<span class="flex min-w-0 flex-1 flex-col gap-1.5">
						<span class="truncate font-semibold" translate="no">
							{name}
						</span>
						<SuggestionWords {suggestions} />
					</span>
				</button>
				{#if his !== undefined}
					<Button
						variant="secondary"
						size="icon"
						class="rounded-full"
						disabled={busy}
						aria-label={t("added.chatDetails.page.addFor", {
							name,
						})}
						onclick={() => void add([his])}
					>
						<CheckIcon weight="bold" />
					</Button>
				{/if}
			</li>
		{/each}
	</ul>
	<p class="text-sm text-muted-foreground">
		{t("added.chatDetails.page.note")}
	</p>
{:else if finished}
	<p class="text-sm text-muted-foreground">
		{t("added.chatDetails.page.none")}
	</p>
{/if}

<SuggestionSheet
	bind:open={
		() => choosing !== null,
		(open) => {
			if (!open) chosen = null;
		}
	}
	addition={choosing}
/>
