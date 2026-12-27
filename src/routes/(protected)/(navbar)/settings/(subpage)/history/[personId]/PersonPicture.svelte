<script lang="ts">
	import CameraIcon from "phosphor-svelte/lib/CameraIcon";
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import { toast } from "svelte-sonner";

	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { pickMedia } from "#lib/platform/media-picker.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import { privateMediaUrl } from "#lib/private-history/media.ts";
	import type { Person } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let { person }: { person: Person } = $props();

	let open = $state(false);
	let busy = $state(false);

	const photos = $derived(
		person.media.filter(({ type }) => type === "photo"),
	);

	/** Sets what `choose` gives, and nothing if he backs out of it. */
	async function set(choose: () => Promise<string | null | undefined>) {
		if (busy) return;
		busy = true;
		try {
			const picture = await choose();
			if (picture === undefined) return;
			await privateHistory.updatePerson({
				id: person.id,
				details: { picture },
			});
			open = false;
		} catch (error) {
			console.error(error);
			toast.error(describePrivateError(error));
		} finally {
			busy = false;
		}
	}

	async function pick(): Promise<string | undefined> {
		const media = await pickMedia("image");
		if (media === null) return undefined;
		return privateHistory.addMedia({ personId: person.id, media });
	}
</script>

<button
	type="button"
	class="relative shrink-0 rounded-full"
	aria-label={t("added.private.picture.change")}
	onclick={() => (open = true)}
>
	<PersonPhoto
		name={person.name}
		photo={person.photo}
		own={person}
		class="size-20"
	/>
	<span
		class="absolute -end-1 -bottom-1 flex size-8 items-center justify-center rounded-full border-2 border-background bg-secondary"
	>
		<CameraIcon weight="fill" class="size-4" />
	</span>
</button>

<ResponsiveDialog.Root bind:open dismissible={!busy}>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[85dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.private.picture.title")}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{t("added.private.picture.description")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-4 overflow-y-auto pb-4"
				drawerClass="px-4"
			>
				<ul class="grid grid-cols-3 gap-1.5">
					<li class="aspect-square">
						<Button
							variant="secondary"
							class="size-full flex-col rounded-xl whitespace-normal"
							disabled={busy}
							onclick={() => set(pick)}
						>
							{#if busy}
								<Spinner />
							{:else}
								<PlusIcon weight="bold" class="size-6" />
							{/if}
							{t("added.private.picture.new")}
						</Button>
					</li>
					{#each photos as { id }, index (id)}
						<li class="aspect-square">
							<button
								type="button"
								class="relative size-full overflow-hidden rounded-xl bg-muted"
								aria-pressed={person.picture === id}
								aria-label={t("added.private.picture.use", {
									number: formatInteger(index + 1),
								})}
								disabled={busy}
								onclick={() => set(() => Promise.resolve(id))}
							>
								<img
									src={privateMediaUrl({ id, small: true })}
									alt=""
									draggable="false"
									class={[
										"size-full object-cover",
										person.picture === id &&
											"rounded-xl border-3 border-primary",
									]}
								/>
								{#if person.picture === id}
									<span
										class="absolute end-1.5 top-1.5 rounded-full bg-primary p-1 text-primary-foreground"
									>
										<CheckIcon
											weight="bold"
											class="size-4"
										/>
									</span>
								{/if}
							</button>
						</li>
					{/each}
				</ul>
				{#if person.picture !== null && person.photo !== null}
					<Button
						variant="secondary"
						size="lg"
						disabled={busy}
						onclick={() => set(() => Promise.resolve(null))}
					>
						{t("added.private.picture.useGrindr")}
					</Button>
				{/if}
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
