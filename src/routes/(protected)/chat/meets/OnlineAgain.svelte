<script module lang="ts">
	import { SvelteSet } from "svelte/reactivity";

	/** Until the app is opened again. */
	const notNow = new SvelteSet<string>();
</script>

<script lang="ts">
	import { signedInProfileIdSnapshot } from "#lib/api/current-session.ts";
	import { conversationIdFor } from "#lib/chat/conversation-id.ts";
	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatRelativeTime } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { askedOnline, askWhoIsOnline } from "#lib/meets/online.svelte.ts";
	import { presences } from "#lib/meets/people.svelte.ts";
	import { verdictNames } from "#lib/private-history/describe.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { getNow } from "#lib/util/now.ts";
	import { untrack } from "svelte";

	/** Someone he wants again is there now. The app never writes by itself. */
	let { last }: { last: ReadonlyMap<string, { at: number }> } = $props();

	const presence = presences();
	const wanted = $derived(
		privateHistory.people
			.filter(
				({ verdict, no, archived, profileId }) =>
					(verdict === "regular" || verdict === "again") &&
					no === null &&
					!archived &&
					profileId !== null,
			)
			.sort(
				(a, b) => (last.get(a.id)?.at ?? 0) - (last.get(b.id)?.at ?? 0),
			),
	);
	const online = $derived(
		wanted.find(
			({ id, profileId }) =>
				!notNow.has(id) &&
				Math.max(
					presence.of(profileId).onlineUntil ?? 0,
					askedOnline(profileId) ?? 0,
				) > getNow(),
		),
	);

	let here = true;
	$effect(() => {
		here = true;
		// Anew every few minutes while this is on the screen.
		void getNow();
		untrack(() => {
			askWhoIsOnline(wanted, () => here).catch((error: unknown) =>
				console.error(error),
			);
		});
		return () => (here = false);
	});

	const chat = $derived.by(() => {
		const ourProfileId = signedInProfileIdSnapshot();
		return online?.profileId && ourProfileId !== null
			? conversationIdFor({ profileId: online.profileId, ourProfileId })
			: null;
	});
</script>

{#if online && chat !== null}
	{@const met = last.get(online.id)}
	<section
		class="flex flex-col gap-3 rounded-3xl bg-green-950/60 p-4"
		data-slot="online-again"
	>
		<div class="flex items-center gap-3">
			<PersonPhoto name={online.name} photo={online.photo} own={online} />
			<span class="flex min-w-0 flex-1 flex-col">
				<span class="truncate font-semibold">
					{t("added.meets.again.online", {
						name:
							nameOfPerson(online) ||
							t("added.private.with.unnamed"),
					})}
				</span>
				<span class="text-sm text-muted-foreground">
					{[
						online.verdict === null
							? ""
							: t(verdictNames[online.verdict]),
						met === undefined
							? ""
							: formatRelativeTime({
									date: met.at,
									baseDate: getNow(),
								}),
					]
						.filter((part) => part !== "")
						.join(", ")}
				</span>
			</span>
		</div>
		<div class="grid grid-cols-2 gap-2">
			<Button size="lg" href="/chat/{chat}">
				{t("added.meets.again.text")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				onclick={() => notNow.add(online.id)}
			>
				{t("added.meets.fill.later")}
			</Button>
		</div>
	</section>
{/if}
