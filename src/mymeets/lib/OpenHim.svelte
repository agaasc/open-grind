<script lang="ts" module>
	import type { Neighbour } from "#lib/mymeets/neighbours.ts";

	class OpenHim {
		profileId = $state<number | null>(null);
	}
	const him = new OpenHim();

	/** Asks in which app to open him. */
	export function openHim(profileId: number): void {
		him.profileId = profileId;
	}
</script>

<script lang="ts">
	import { beforeNavigate } from "$app/navigation";
	import { toast } from "svelte-sonner";

	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { contactWith } from "#lib/meets/people.svelte.ts";
	import { linkTo, neighbours } from "#lib/mymeets/neighbours.ts";
	import { faceOf } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let here = $state.raw(new Set<Neighbour>());

	const profileId = $derived(him.profileId);
	const person = $derived(
		profileId === null ? null : privateHistory.person(profileId),
	);
	const face = $derived(faceOf({ person, profileId }));
	const account = $derived(contactWith(profileId)?.account ?? null);

	$effect(() => {
		if (profileId === null) return;
		const apps = ["opengrind", "grindr"] as const;
		Promise.all(apps.map((app) => neighbours.isHere(app))).then(
			(found) =>
				(here = new Set<Neighbour>(
					apps.filter((_, index) => found[index]),
				)),
			(error: unknown) => console.error(error),
		);
	});

	// A chat is in another app, so every way to one ends here.
	beforeNavigate(({ to, cancel }) => {
		const [, a, b] =
			/^\/chat\/(\d+):(\d+)$/.exec(
				decodeURIComponent(to?.url.pathname ?? ""),
			) ?? [];
		if (a === undefined || b === undefined) return;
		cancel();
		openHim(Number(a) || Number(b));
	});

	function go(url: string) {
		him.profileId = null;
		neighbours.open(url).then(
			(opened) => {
				if (!opened) toast.error(t("added.mymeets.open.failed"));
			},
			(error: unknown) => {
				console.error(error);
				toast.error(t("added.mymeets.open.failed"));
			},
		);
	}
</script>

<ResponsiveDialog.Root
	bind:open={
		() => profileId !== null, (open) => !open && (him.profileId = null)
	}
>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex flex-col gap-4">
			<ResponsiveDialog.Header
				class="flex flex-row items-center gap-3 text-start"
				drawerClass="px-4 py-0"
			>
				<PersonPhoto
					name={face.name}
					photo={face.photo}
					own={person}
					{profileId}
					class="size-12"
				/>
				<ResponsiveDialog.Title class="min-w-0 truncate text-xl">
					{t("added.mymeets.open.title", {
						name: face.name || t("added.private.with.unnamed"),
					})}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex flex-col gap-2.5 pb-2"
				drawerClass="px-4"
			>
				{#if profileId !== null}
					{#if here.has("opengrind")}
						<Button
							size="lg"
							onclick={() => go(linkTo.profile(profileId))}
						>
							{t("added.mymeets.open.profile")}
						</Button>
						<Button
							size="lg"
							variant="secondary"
							onclick={() => go(linkTo.chat(profileId))}
						>
							{t("added.mymeets.open.chat")}
						</Button>
					{/if}
					{#if here.has("grindr") && account !== null}
						<Button
							size="lg"
							variant="secondary"
							onclick={() =>
								go(linkTo.grindrChat({ profileId, account }))}
						>
							{t("added.mymeets.open.grindr")}
						</Button>
					{/if}
					{#if !here.has("opengrind") && !(here.has("grindr") && account !== null)}
						<p class="py-4 text-center" role="status">
							{t("added.mymeets.open.none")}
						</p>
					{/if}
				{/if}
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
