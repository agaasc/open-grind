<script lang="ts">
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import StarIcon from "phosphor-svelte/lib/StarIcon";
	import ThumbsDownIcon from "phosphor-svelte/lib/ThumbsDownIcon";
	import ThumbsUpIcon from "phosphor-svelte/lib/ThumbsUpIcon";

	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { Toggle } from "#lib/components/ui/toggle/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import {
		likedTags,
		type Taste,
		tasteKinds,
		type Tastes,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";

	let {
		open = $bindable(),
		name,
		tastes,
		onChange,
	}: {
		open: boolean;
		name: string;
		tastes: Tastes;
		onChange: (tastes: Tastes) => void;
	} = $props();

	let draft = $state.raw<Tastes>({});
	let own = $state("");
	const kinks = $derived(likedTags(privateHistory.settings));
	const offered = $derived.by(() => {
		const names = privateHistory.settings.tastes;
		const all = [...new Set([...names, ...Object.keys(draft)])];
		return all.sort(
			(a, b) =>
				Number(kinks.includes(b)) - Number(kinks.includes(a)) ||
				a.localeCompare(b),
		);
	});

	let wasOpen = false;
	$effect(() => {
		if (open === wasOpen) return;
		wasOpen = open;
		if (open) draft = tastes;
		// However it was closed: nothing of it is lost.
		else if (!deepEqual(draft, tastes)) onChange(draft);
	});

	dismissOnBackGesture({
		active: () => open,
		dismiss: () => (open = false),
	});

	function set({ tag, taste }: { tag: string; taste: Taste }) {
		const { [tag]: before, ...others } = draft;
		draft = before === taste ? others : { ...others, [tag]: taste };
	}

	function addOwn(event: SubmitEvent) {
		event.preventDefault();
		const typed = own.trim();
		if (typed === "") return;
		own = "";
		const known = offered.find(
			(tag) => tag.toLowerCase() === typed.toLowerCase(),
		);
		const tag = known ?? typed;
		draft = { ...draft, [tag]: "likes" };
		if (known !== undefined) return;
		privateHistory
			.updateSettings({
				tastes: [...privateHistory.settings.tastes, tag],
			})
			.catch((error: unknown) => console.error(error));
	}
</script>

<Drawer.Root bind:open>
	<Drawer.Content class="mx-auto max-w-160">
		<Drawer.Header>
			<Drawer.Title>
				{name === ""
					? t("added.private.taste.questionUnnamed")
					: t("added.private.taste.question", { name })}
			</Drawer.Title>
		</Drawer.Header>
		<Drawer.Body
			class="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto px-4 py-1"
			data-autofocus
		>
			<ul class="flex flex-col">
				{#each offered as tag (tag)}
					<li
						class="flex min-h-13.5 items-center gap-2 border-b last:border-b-0"
					>
						<span class="flex min-w-0 flex-1 items-center gap-2">
							<span class="truncate" translate="no">{tag}</span>
							{#if kinks.includes(tag)}
								<StarIcon
									weight="fill"
									class="size-4 shrink-0 text-primary"
									aria-label={t("added.private.taste.mine")}
								/>
							{/if}
						</span>
						{#each tasteKinds as taste (taste)}
							<Toggle
								size="lg"
								aria-label={t(
									`added.private.taste.a11y.${taste}`,
									{
										tag,
									},
								)}
								class={[
									"w-13 bg-secondary",
									taste === "likes"
										? "aria-pressed:bg-primary aria-pressed:text-primary-foreground"
										: "aria-pressed:bg-destructive aria-pressed:text-background",
								]}
								bind:pressed={
									() => draft[tag] === taste,
									() => set({ tag, taste })
								}
							>
								{#if taste === "likes"}
									<ThumbsUpIcon weight="bold" />
								{:else}
									<ThumbsDownIcon weight="bold" />
								{/if}
							</Toggle>
						{/each}
					</li>
				{/each}
			</ul>
			<form class="flex gap-2 px-px" onsubmit={addOwn}>
				<Input
					bind:value={own}
					aria-label={t("added.private.taste.own")}
					placeholder={t("added.private.taste.own")}
					maxlength={40}
					autocomplete="off"
				/>
				<Button
					type="submit"
					variant="secondary"
					disabled={own.trim() === ""}
				>
					<PlusIcon weight="bold" />
					{t("added.private.settings.add")}
				</Button>
			</form>
			<p class="text-sm text-muted-foreground">
				{t("added.private.taste.note")}
			</p>
		</Drawer.Body>
		<Drawer.Footer>
			<Drawer.Close class={buttonVariants({ variant: "default" })}>
				{t("added.private.with.done")}
			</Drawer.Close>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>
