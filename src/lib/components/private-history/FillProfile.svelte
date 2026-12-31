<script lang="ts">
	import { toast } from "svelte-sonner";

	import { addSuggestions } from "#lib/chat-details/chat-details.svelte.ts";
	import type { OnProfile } from "#lib/chat-details/suggest.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Checkbox } from "#lib/components/ui/checkbox/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Learned } from "#lib/meets/fill.ts";
	import { fillOffer } from "#lib/meets/fill-offer.svelte.ts";
	import { knownProfile } from "#lib/meets/known.svelte.ts";
	import { wishName } from "#lib/meets/match.svelte.ts";
	import { wishOfPosition } from "#lib/meets/match.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { wishOfTag } from "#lib/private-history/words.ts";
	import PersonPhoto from "./PersonPhoto.svelte";

	const offer = $derived(privateHistory.loaded ? fillOffer.current : null);
	const person = $derived(offer?.person ?? null);
	const learned = $derived(offer?.learned ?? []);
	const close = () => (fillOffer.current = null);

	const idOf = ({ key, value }: Learned) => `${key}:${value}`;
	const nameOf = (one: Learned): string => {
		switch (one.key) {
			case "sexualPosition":
				return wishName(wishOfPosition(one.value));
			case "meetAt":
				return t("added.meets.filter.host");
			case "tastes":
				return one.value;
			case "profileTags":
				return wishName(wishOfTag(one.value));
		}
	};
	let left = $state.raw<string[]>([]);
	$effect(() => {
		if (offer !== null) left = [];
	});
	const chosen = $derived(learned.filter((one) => !left.includes(idOf(one))));
	let busy = $state(false);

	async function add() {
		const profileId = person?.profileId ?? null;
		if (busy || person === null || profileId === null) return;
		busy = true;
		const owner = {
			profileId,
			name: person.name || null,
			photo: person.photo,
		};
		try {
			const theirs = knownProfile(profileId) as OnProfile;
			await addSuggestions([
				{
					...{ owner, theirs },
					suggestions: chosen.flatMap((one) =>
						one.key === "tastes"
							? []
							: [
									{
										...{ id: idOf(one), key: one.key },
										...{ value: one.value, said: "" },
										...{ question: null, instead: null },
										health: false,
									},
								],
					),
				},
			]);
			const own = chosen.filter(({ key }) => key === "tastes");
			if (own.length > 0)
				await privateHistory.setTastes({
					profile: owner,
					tastes: {
						...person.tastes,
						...Object.fromEntries(
							own.map(({ value }) => [value, "likes" as const]),
						),
					},
				});
			close();
			toast.success(t("added.private.person.saved"));
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			busy = false;
		}
	}
</script>

<ResponsiveDialog.Root
	bind:open={
		() => offer !== null,
		(open) => {
			if (!open) close();
		}
	}
>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[85dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.meets.fill.title")}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-2 overflow-y-auto"
				drawerClass="px-4"
			>
				{#if person !== null}
					<div class="flex items-center gap-3 pb-1 font-semibold">
						<PersonPhoto
							name={person.name}
							photo={person.photo}
							own={person}
							class="size-11"
						/>
						<span class="truncate" translate="no">
							{nameOfPerson(person) ||
								t("added.private.with.unnamed")}
						</span>
					</div>
				{/if}
				{#each learned as one (idOf(one))}
					{@const id = idOf(one)}
					<label class="flex min-h-12 items-center gap-3">
						<span class="flex-1">{nameOf(one)}</span>
						<Checkbox
							bind:checked={
								() => !left.includes(id),
								(on) =>
									(left = on
										? left.filter((other) => other !== id)
										: [...left, id])
							}
						/>
					</label>
				{/each}
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer drawerClass="pt-0">
				<Button
					size="lg"
					disabled={chosen.length === 0}
					aria-busy={busy}
					onclick={add}
				>
					{t("added.meets.fill.add", {
						number: formatInteger(chosen.length),
					})}
				</Button>
				<Button size="lg" variant="secondary" onclick={close}>
					{t("added.meets.fill.later")}
				</Button>
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
