<script module lang="ts">
	import { SvelteSet } from "svelte/reactivity";

	/** Until the app is opened again. */
	const hidden = new SvelteSet<string>();
</script>

<script lang="ts">
	import type { Snippet } from "svelte";
	import { toast } from "svelte-sonner";

	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import PlanEditor from "#lib/components/private-history/PlanEditor.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { noted, passOver } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { bothWant, planIn } from "#lib/meets/chat-words.ts";
	import { nextPlanWith } from "#lib/meets/plan-text.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { ProfileOfPerson } from "#lib/private-history/private-history-state.svelte.ts";
	import { getNow } from "#lib/util/now.ts";
	import SuggestionCard from "./SuggestionCard.svelte";

	const DAY = 24 * 60 * 60_000;
	const MAX_SAID = 60;

	/** What a chat suggests for the journal, or else what comes after it. */
	let { owner, children }: { owner: ProfileOfPerson; children: Snippet } =
		$props();

	const { profileId } = $derived(owner);
	const person = $derived(privateHistory.person(profileId));
	const lines = $derived(
		chatCache()
			?.chats.find((chat) => chat.profileId === profileId)
			?.messages.filter(({ reaction, unsent }) => !reaction && !unsent) ??
			[],
	);
	const planned = $derived(person === null ? null : nextPlanWith(person.id));
	const isOpen = (id: string) =>
		!hidden.has(id) && noted(profileId).passed?.includes(id) !== true;
	const wanted = $derived(
		planned !== null || person?.no
			? null
			: planIn(lines, { now: getNow(), within: DAY }),
	);
	const planId = $derived(wanted === null ? "" : `plan:${wanted.line.id}`);
	const both = $derived(
		planned === null &&
			!person?.no &&
			person?.step !== "both" &&
			(person === null || !privateHistory.hasMet(person)) &&
			bothWant(lines, { now: getNow(), within: 3 * DAY }),
	);
	const said = $derived.by(() => {
		const text = wanted?.line.text ?? "";
		return text.length > MAX_SAID ? `${text.slice(0, MAX_SAID)}…` : text;
	});

	let planning = $state(false);
	let planFor = $state<string[]>([]);
	async function run(work: () => Promise<unknown>) {
		try {
			await work();
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		}
	}
	const plan = () =>
		run(async () => {
			planFor = [await privateHistory.addProfile(owner)];
			planning = true;
		});
</script>

{#if wanted !== null && isOpen(planId)}
	<SuggestionCard
		label={t("added.meets.plan.title")}
		title={t("added.meets.chat.plan", { said })}
		onclose={() => hidden.add(planId)}
	>
		<div class="grid grid-cols-2 gap-2">
			<Button size="lg" onclick={() => void plan()}>
				{t("added.meets.chat.doPlan")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				onclick={() => void run(() => passOver(owner, [planId]))}
			>
				{t("added.chatDetails.no.no")}
			</Button>
		</div>
	</SuggestionCard>
{:else if both && isOpen("both")}
	<SuggestionCard
		label={t("added.private.step.title")}
		title={t("added.meets.chat.both")}
		onclose={() => hidden.add("both")}
	>
		<div class="grid grid-cols-2 gap-2">
			<Button
				size="lg"
				onclick={() =>
					void run(() =>
						privateHistory.note({
							profile: owner,
							details: { step: "both" },
						}),
					)}
			>
				{t("added.meets.ask.yes")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				onclick={() => void run(() => passOver(owner, ["both"]))}
			>
				{t("added.chatDetails.no.no")}
			</Button>
		</div>
	</SuggestionCard>
{:else}
	{@render children()}
{/if}
<PlanEditor
	startPeople={planFor}
	start={wanted?.when ?? null}
	plan={null}
	bind:open={planning}
/>
