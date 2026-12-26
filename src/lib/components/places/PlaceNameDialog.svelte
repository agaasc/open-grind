<script lang="ts" module>
	import type { Spot } from "#lib/places/model.ts";

	/** A place while it gets its name. */
	export type PlaceDraft = Spot & { id: string | null; name: string };
</script>

<script lang="ts">
	import MapTrifoldIcon from "phosphor-svelte/lib/MapTrifoldIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { PLACE_NAME_LENGTH } from "#lib/places/model.ts";

	let {
		open = $bindable(),
		draft = $bindable(),
		onsave,
		onspot,
	}: {
		open: boolean;
		draft: PlaceDraft;
		onsave: (options: { go: boolean }) => void;
		onspot: () => void;
	} = $props();

	const fieldId = $props.id();
	const isNew = $derived(draft.id === null);
	const named = $derived(draft.name.trim() !== "");
	const ideas = $derived([
		t("added.places.home"),
		t("added.places.work"),
		...(draft.area === "" ? [] : [draft.area.split(",")[0] ?? ""]),
	]);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (named) onsave({ go: isNew });
	}
</script>

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content dialogProps={{ showCloseButton: true }}>
			<form class="contents" onsubmit={submit}>
				<ResponsiveDialog.Header>
					<ResponsiveDialog.Title>
						{isNew
							? t("added.places.nameTitle")
							: t("added.places.changeTitle")}
					</ResponsiveDialog.Title>
					<ResponsiveDialog.Description>
						{#if draft.area === ""}
							{t("added.places.onMap")}
						{:else}
							<span translate="no">{draft.area}</span>
						{/if}
					</ResponsiveDialog.Description>
				</ResponsiveDialog.Header>
				<ResponsiveDialog.Body
					class="flex flex-col gap-3 py-2"
					drawerClass="px-4"
				>
					<label
						for={fieldId}
						class="px-1 text-sm text-muted-foreground"
					>
						{t("added.places.name")}
					</label>
					<Input
						id={fieldId}
						bind:value={draft.name}
						autocomplete="off"
						maxlength={PLACE_NAME_LENGTH}
						data-autofocus
					/>
					{#if isNew}
						<div class="flex flex-wrap gap-2">
							{#each ideas as idea (idea)}
								<Button
									variant="secondary"
									class="h-11 max-w-full rounded-full px-4"
									onclick={() => (draft.name = idea)}
								>
									<span class="truncate">{idea}</span>
								</Button>
							{/each}
						</div>
					{:else}
						<Button variant="secondary" onclick={onspot}>
							<MapTrifoldIcon class="size-5" />
							{t("added.places.changeSpot")}
						</Button>
					{/if}
				</ResponsiveDialog.Body>
				<ResponsiveDialog.Footer>
					<Button type="submit" disabled={!named}>
						{isNew
							? t("added.places.saveAndGo")
							: t("added.places.save")}
					</Button>
					{#if isNew}
						<Button
							variant="secondary"
							disabled={!named}
							onclick={() => onsave({ go: false })}
						>
							{t("added.places.onlySave")}
						</Button>
					{/if}
				</ResponsiveDialog.Footer>
			</form>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
