<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import SlidersHorizontalIcon from "phosphor-svelte/lib/SlidersHorizontalIcon";

	import DisplayName from "#lib/components/profile/DisplayName.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { setSubpageActions } from "#lib/components/shared/subpage-actions-context.svelte.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { SavedProfile } from "#lib/saved-profiles/model.ts";
	import {
		savedFace,
		savedProfiles,
	} from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import { observeIntersection } from "#lib/util/observe-intersection.ts";

	setSubpageActions(actions);

	const PAGE = 60;
	const kinds = ["all", "gone", "blocked"] as const;

	let kind = $state<(typeof kinds)[number]>("all");
	let typed = $state("");
	let most = $state(PAGE);

	const wanted = $derived(typed.trim().toLocaleLowerCase());
	const profiles = $derived(
		savedProfiles.all.filter(
			({ gone, blockedAt, name }) =>
				(kind === "all" ||
					(kind === "gone" ? gone !== null : blockedAt !== null)) &&
				(wanted === "" ||
					(name ?? "").toLocaleLowerCase().includes(wanted)),
		),
	);

	function about({ gone, blockedAt, seenAt }: SavedProfile): string {
		const date = formatDate({ date: seenAt, preset: "monthDay" });
		if (blockedAt !== null) return t("added.savedProfiles.rowUs", { date });
		if (gone?.blocked) return t("added.savedProfiles.rowThem", { date });
		return t("added.savedProfiles.row", { date });
	}
</script>

{#snippet actions()}
	<Button
		variant="ghost"
		size="icon-lg"
		href="/settings/app/saved-profiles/settings"
		aria-label={t("added.savedProfiles.settings")}
	>
		<SlidersHorizontalIcon class="size-6" />
	</Button>
{/snippet}

<Input
	type="search"
	bind:value={() => typed, (text: string) => ((typed = text), (most = PAGE))}
	placeholder={t("added.savedProfiles.search")}
	aria-label={t("added.savedProfiles.search")}
	autocomplete="off"
/>
<div
	role="group"
	aria-label={t("added.savedProfiles.title")}
	class="flex flex-wrap gap-2"
>
	{#each kinds as one (one)}
		<Button
			variant={kind === one ? "default" : "secondary"}
			class="h-11 rounded-full px-4"
			aria-pressed={kind === one}
			onclick={() => {
				kind = one;
				most = PAGE;
			}}
		>
			{t(`added.savedProfiles.kinds.${one}`)}
		</Button>
	{/each}
</div>
{#if !savedProfiles.loaded}
	<Spinner class="mx-auto my-8 size-8" />
{:else}
	<p class="px-1 text-sm text-muted-foreground" role="status">
		{t("added.savedProfiles.count", {
			count: profiles.length,
		})}{#if kind === "gone"}{" "}{t("added.savedProfiles.goneNote")}{/if}
	</p>
	<ul class="flex flex-col" data-slot="saved-profiles">
		{#each profiles.slice(0, most) as profile (profile.id)}
			<li>
				<a
					href="/profile/{profile.id}"
					class="flex min-h-18 items-center gap-3 border-b py-2"
				>
					<UserAvatar
						mediaHash={profile.photos[0] ?? null}
						profileId={profile.id}
						saved={savedFace(profile)}
						class="size-13 shrink-0 overflow-hidden rounded-xl"
					/>
					<span class="flex min-w-0 flex-1 flex-col gap-0.5">
						<span class="truncate font-semibold">
							<DisplayName
								name={profile.name}
							/>{#if profile.age !== null}, {profile.age}{/if}
						</span>
						<span class="truncate text-sm text-muted-foreground">
							{about(profile)}
						</span>
					</span>
					<CaretRightIcon
						class="size-4 shrink-0 text-muted-foreground"
					/>
				</a>
			</li>
		{/each}
	</ul>
	{#if profiles.length > most}
		{#key most}
			<div
				class="h-1"
				use:observeIntersection={{
					handle: () => (most += PAGE),
					rootMargin: "600px",
				}}
			></div>
		{/key}
	{/if}
{/if}
