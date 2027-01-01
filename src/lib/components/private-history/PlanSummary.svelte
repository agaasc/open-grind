<script lang="ts">
	import CopyIcon from "phosphor-svelte/lib/CopyIcon";
	import ShareNetworkIcon from "phosphor-svelte/lib/ShareNetworkIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { knownProfile } from "#lib/meets/known.svelte.ts";
	import {
		healthSaid,
		knownOf,
		matchFor,
		wishName,
	} from "#lib/meets/match.svelte.ts";
	import { onceEach } from "#lib/private-history/words.ts";
	import { wishOfPosition } from "#lib/meets/match.ts";
	import { planNames, planWhen } from "#lib/meets/plan-text.svelte.ts";
	import { letDowns } from "#lib/meets/plans.ts";
	import type { Plan } from "#lib/private-history/model.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { shareText } from "#lib/meets/share.ts";
	import MatchBadge from "./MatchBadge.svelte";
	import PersonPhoto from "./PersonPhoto.svelte";
	import PlanEditor from "./PlanEditor.svelte";

	/** All that is good to know before he comes. */
	let { plan, open = $bindable() }: { plan: Plan; open: boolean } = $props();

	const people = $derived(
		plan.people.flatMap((id) => {
			const person = privateHistory.personById(id);
			if (person === null) return [];
			const { profileId } = person;
			const known =
				profileId === null
					? null
					: knownOf({ profileId, metres: null });
			const liked = (likes: boolean) =>
				known === null
					? []
					: [...known.tags].flatMap(([key, is]) =>
							is === likes ? [wishName(key)] : [],
						);
			return [
				{
					...{ person, letDown: letDowns(privateHistory.plans, id) },
					match:
						profileId === null
							? null
							: matchFor({ profileId, metres: null }),
					likes: onceEach([
						...(known?.position
							? [wishName(wishOfPosition(known.position))]
							: []),
						...[...(known?.safe ?? [])].map(wishName),
						...liked(true),
					]),
					dislikes: onceEach(liked(false)),
					health: healthSaid(knownProfile(profileId)),
				},
			];
		}),
	);

	let editing = $state(false);
	let busy = $state(false);
	async function run(work: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			busy = false;
		}
	}
	const cancel = () =>
		run(async () => {
			const { kind, v, id, createdAt, updatedAt, ...draft } = plan;
			void [kind, v, createdAt, updatedAt];
			await privateHistory.savePlan({
				id,
				draft: { ...draft, outcome: "iCancelled" },
			});
			open = false;
		});

	async function copy() {
		try {
			await navigator.clipboard.writeText(plan.address);
			toast.success(t("added.meets.summary.copied"));
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.failed"));
		}
	}
	async function tell() {
		const text = [
			t("added.meets.summary.message", {
				name: planNames(plan),
				when: planWhen(plan),
			}),
			[plan.place, plan.address].filter((one) => one !== "").join(", "),
		]
			.filter((line) => line !== "")
			.join("\n");
		if ((await shareText(text)) === "copied")
			toast.success(t("added.meets.summary.messageCopied"));
	}
</script>

{#snippet chips(title: string, names: readonly string[], strong = false)}
	{#if names.length > 0}
		<section class="flex flex-col gap-1.5">
			<h3 class="text-sm text-muted-foreground">{title}</h3>
			<div class="flex flex-wrap gap-1.5">
				{#each names as name (name)}
					<span
						class={[
							"rounded-full px-3 py-1 text-sm",
							strong
								? "bg-primary/20 text-primary"
								: "bg-secondary",
						]}
					>
						{name}
					</span>
				{/each}
			</div>
		</section>
	{/if}
{/snippet}

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[92dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{planNames(plan)}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{[planWhen(plan), plan.place]
						.filter((one) => one !== "")
						.join(", ")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-4 overflow-y-auto pb-2"
				drawerClass="px-4"
				dialogClass="-mx-1 px-1"
			>
				{#if plan.address !== ""}
					<div class="flex items-center gap-2">
						<span class="min-w-0 flex-1 wrap-anywhere">
							{plan.address}
						</span>
						<Button variant="secondary" onclick={copy}>
							<CopyIcon weight="bold" />
							{t("added.meets.summary.copy")}
						</Button>
					</div>
				{/if}
				{#if plan.note !== ""}
					<p class="wrap-anywhere whitespace-pre-line" translate="no">
						{plan.note}
					</p>
				{/if}
				{@render chips(t("added.meets.plan.agreed"), plan.agreed, true)}
				{#each people as { person, match, likes, dislikes, health, letDown } (person.id)}
					<div
						class="flex flex-col gap-3 rounded-2xl bg-card p-4"
						data-slot="plan-person"
					>
						<a
							href={person.profileId === null
								? `/settings/history/${person.id}`
								: `/profile/${person.profileId}`}
							class="flex items-center gap-3"
						>
							<PersonPhoto
								name={person.name}
								photo={person.photo}
								own={person}
							/>
							<span
								class="min-w-0 flex-1 truncate font-semibold"
								translate="no"
							>
								{nameOfPerson(person) ||
									t("added.private.with.unnamed")}
							</span>
							{#if match !== null}
								<MatchBadge {match} class="text-xl" />
							{/if}
						</a>
						{#if letDown > 0}
							<p class="text-sm text-orange-300">
								{t("added.meets.letDown", { count: letDown })}
							</p>
						{/if}
						{@render chips(t("added.meets.summary.likes"), likes)}
						{@render chips(
							t("added.meets.summary.dislikes"),
							dislikes,
						)}
						{#if health !== ""}
							<section class="flex flex-col gap-0.5">
								<h3 class="text-sm text-muted-foreground">
									{t("added.meets.into.group.health")}
								</h3>
								<p class="text-sm">{health}</p>
							</section>
						{/if}
					</div>
				{/each}
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer drawerClass="pt-0">
				<Button size="lg" onclick={tell}>
					<ShareNetworkIcon weight="bold" />
					{t("added.meets.summary.tell")}
				</Button>
				<div class="flex gap-2">
					<Button
						size="lg"
						variant="secondary"
						class="flex-1"
						onclick={() => (editing = true)}
					>
						{t("added.meets.plan.change")}
					</Button>
					<Button
						size="lg"
						variant="destructive"
						class="flex-1"
						aria-busy={busy}
						onclick={cancel}
					>
						{t("added.meets.plan.cancel")}
					</Button>
				</div>
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
<PlanEditor {plan} bind:open={editing} />
