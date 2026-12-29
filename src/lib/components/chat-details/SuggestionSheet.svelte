<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import { SvelteSet } from "svelte/reactivity";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		type Addition,
		addSuggestions,
	} from "#lib/chat-details/chat-details.svelte.ts";
	import type { Suggestion } from "#lib/chat-details/suggest.ts";
	import { fieldOf, wordsFor } from "#lib/chat-details/words-for.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { nameFor, passOver } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		open = $bindable(false),
		addition,
	}: { open?: boolean; addition: Addition | null } = $props();

	let busy = $state(false);
	/** Those ticked the other way than at first. */
	const flipped = new SvelteSet<string>();
	const suggestions = $derived(addition?.suggestions ?? []);
	const isOn = ({ id, health }: Suggestion) => flipped.has(id) === health;
	const picked = $derived(suggestions.filter(isOn));
	const name = $derived(
		nameFor(addition?.owner.profileId, addition?.owner.name),
	);

	$effect(() => {
		if (!open) flipped.clear();
	});

	async function saving(work: Promise<void>, done: string | null) {
		if (busy) return;
		busy = true;
		try {
			await work;
			open = false;
			if (done !== null) toast.success(done);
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

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[85dvh] flex-col"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header>
				<ResponsiveDialog.Title>
					{name === null
						? t("added.chatDetails.sheet.titleNoName")
						: t("added.chatDetails.sheet.title", { name })}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{t("added.chatDetails.sheet.note")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="overflow-y-auto py-2"
				drawerClass="px-4"
			>
				<div class="flex flex-col rounded-3xl bg-muted/60 px-4">
					{#each suggestions as suggestion (suggestion.id)}
						{@const { id, said, question, health } = suggestion}
						{@const on = isOn(suggestion)}
						{@const field = fieldOf(suggestion)}
						<button
							type="button"
							role="checkbox"
							aria-checked={on}
							class="flex min-h-15 items-center gap-3.5 border-b py-2.5 text-start last:border-b-0"
							onclick={() =>
								flipped.delete(id) || flipped.add(id)}
						>
							<span
								class={[
									"grid size-6.5 shrink-0 place-items-center rounded-full",
									on
										? "bg-primary text-primary-foreground"
										: "border-2 border-muted-foreground/60",
								]}
							>
								{#if on}<CheckIcon
										weight="bold"
										class="size-4"
									/>{/if}
							</span>
							<span class="flex min-w-0 flex-1 flex-col gap-0.5">
								<span
									class="flex flex-wrap items-baseline gap-x-2 font-medium"
								>
									{wordsFor(suggestion)}
									{#if field !== null}
										<span
											class="text-sm font-normal text-muted-foreground"
										>
											{field}
										</span>
									{/if}
								</span>
								{#if question !== null}
									<span
										class="line-clamp-2 text-sm wrap-anywhere text-muted-foreground"
									>
										{t("added.chatDetails.sheet.asked", {
											question,
										})}
									</span>
								{/if}
								<span
									class="line-clamp-3 text-sm wrap-anywhere text-muted-foreground"
								>
									{t("added.chatDetails.sheet.said", {
										said,
									})}
								</span>
								{#if health}
									<span class="text-sm text-muted-foreground">
										{t("added.chatDetails.sheet.health")}
									</span>
								{/if}
							</span>
						</button>
					{/each}
				</div>
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer>
				<Button
					size="lg"
					disabled={busy || picked.length === 0}
					onclick={() =>
						addition &&
						void saving(
							addSuggestions([
								{ ...addition, suggestions: picked },
							]),
							t("added.chatDetails.saved"),
						)}
				>
					{t("added.chatDetails.sheet.add", {
						count: picked.length,
					})}
				</Button>
				<Button
					size="lg"
					variant="ghost"
					disabled={busy}
					onclick={() =>
						addition &&
						void saving(
							passOver(
								addition.owner,
								suggestions.map(({ id }) => id),
							),
							null,
						)}
				>
					{t("added.chatDetails.sheet.never")}
				</Button>
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
