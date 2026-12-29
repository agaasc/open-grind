<script lang="ts">
	import ChatCircleIcon from "phosphor-svelte/lib/ChatCircleIcon";
	import StarIcon from "phosphor-svelte/lib/StarIcon";
	import { untrack } from "svelte";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { possibleNames } from "#lib/details/details.svelte.ts";
	import { nameInProfile, otherWords } from "#lib/details/find-name.ts";
	import { MAX_NAME } from "#lib/details/model.ts";
	import { t } from "#lib/i18n/index.ts";
	import { fold } from "#lib/search/match.ts";

	let {
		open = $bindable(),
		onGrindr,
		current,
		note,
		about,
		written,
		onsave,
	}: {
		open: boolean;
		onGrindr: string | null;
		current: string | null;
		/** Our favorite note about him. */
		note: string;
		/** His own text on his profile. */
		about: string | null;
		/** What he called himself in the chat. */
		written: string | null;
		/** Answers whether it was saved. */
		onsave: (name: string) => Promise<boolean>;
	} = $props();

	const fieldId = $props.id();

	let typed = $state("");
	let busy = $state(false);

	const name = $derived(typed.trim());
	const names = $derived(
		open
			? possibleNames({
					note,
					onProfile: nameInProfile({ displayName: onGrindr, about }),
					written,
				})
			: [],
	);
	const words = $derived(open ? otherWords(note, names) : []);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			typed = current ?? names.find(({ sure }) => sure)?.name ?? "";
		});
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy || name === "") return;
		busy = true;
		if (await onsave(name)) open = false;
		busy = false;
	}
</script>

{#snippet choice(word: string)}
	{@const chosen = fold(word) === fold(name)}
	<Button
		variant={chosen ? "default" : "secondary"}
		class="h-11 max-w-full rounded-full px-4"
		aria-pressed={chosen}
		onclick={() => (typed = word)}
	>
		<span class="truncate" translate="no">{word}</span>
	</Button>
{/snippet}

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[85dvh] flex-col"
			dialogProps={{ showCloseButton: true }}
		>
			<form class="contents" onsubmit={submit}>
				<ResponsiveDialog.Header>
					<ResponsiveDialog.Title>
						{onGrindr
							? t("added.names.of", { name: onGrindr })
							: t("added.names.one")}
					</ResponsiveDialog.Title>
				</ResponsiveDialog.Header>
				<ResponsiveDialog.Body
					class="flex flex-col gap-3 overflow-y-auto py-2"
					drawerClass="px-4"
				>
					<label
						for={fieldId}
						class="px-1 text-sm text-muted-foreground"
					>
						{t("added.names.field")}
					</label>
					<Input
						id={fieldId}
						autocomplete="off"
						autocapitalize="words"
						spellcheck={false}
						maxlength={MAX_NAME}
						bind:value={typed}
					/>
					{#if note.trim() !== ""}
						<div
							class="flex gap-3 rounded-2xl border bg-secondary/40 px-4 py-3"
							data-slot="name-note"
						>
							<StarIcon
								weight="fill"
								class="mt-0.5 size-5 shrink-0 text-primary"
							/>
							<span class="flex min-w-0 flex-col gap-0.5">
								<span class="text-sm text-muted-foreground">
									{t("added.names.yourNote")}
								</span>
								<span class="wrap-anywhere" translate="no">
									{note}
								</span>
							</span>
						</div>
					{/if}
					{#if written !== null}
						<p
							class="flex items-center gap-2 px-1 text-sm text-muted-foreground"
						>
							<ChatCircleIcon class="size-4.5 shrink-0" />
							{t("added.names.inChat", { name: written })}
						</p>
					{/if}
					{#if names.length > 0}
						<h3 class="px-1 pt-1 text-sm text-muted-foreground">
							{t("added.names.likely")}
						</h3>
						<div class="flex flex-wrap gap-2">
							{#each names as one (one.name)}
								{@render choice(one.name)}
							{/each}
						</div>
					{/if}
					{#if words.length > 0}
						<h3 class="px-1 pt-1 text-sm text-muted-foreground">
							{t("added.names.words")}
						</h3>
						<div class="flex flex-wrap gap-2">
							{#each words as word (word)}
								{@render choice(word)}
							{/each}
						</div>
					{/if}
				</ResponsiveDialog.Body>
				<ResponsiveDialog.Footer>
					<Button type="submit" disabled={busy || name === ""}>
						{t("added.phones.save")}
					</Button>
				</ResponsiveDialog.Footer>
			</form>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
