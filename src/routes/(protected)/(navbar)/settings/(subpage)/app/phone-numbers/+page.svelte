<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import { onMount } from "svelte";
	import { SvelteMap } from "svelte/reactivity";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import CodeField from "#lib/components/phones/CodeField.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import {
		hasCode,
		isCode,
		showNumber,
		withCode,
	} from "#lib/phones/number.ts";
	import {
		codesToOffer,
		findAll,
		type FoundPhone,
		savePhones,
	} from "#lib/phones/phones.svelte.ts";

	let { data }: { data: { ourProfileId: number } } = $props();

	let found = $state.raw<FoundPhone[] | null>(null);
	let chats = $state(0);
	let asking = $state(false);
	let saving = $state(false);
	/** One number at most for each person. */
	const chosen = new SvelteMap<number, string>();
	const codes = new SvelteMap<number, string>();
	const complete = $derived(chatCache()?.phase === "done");

	function look({ tick }: { tick: boolean }) {
		const result = findAll(data.ourProfileId);
		found = result.found;
		chats = result.chats;
		chosen.clear();
		codes.clear();
		asking = false;
		for (const { owner, number, sure, saved } of result.found) {
			if (tick && sure && saved === null && !chosen.has(owner.profileId))
				chosen.set(owner.profileId, number);
		}
	}

	onMount(() => {
		oldChats
			.load()
			.catch((error: unknown) => console.error(error))
			.finally(() => look({ tick: true }));
	});

	const picked = $derived(
		(found ?? []).filter(
			({ owner, number }) => chosen.get(owner.profileId) === number,
		),
	);
	const codeless = $derived(picked.filter(({ number }) => !hasCode(number)));

	const offers = $derived(asking ? codesToOffer() : []);

	function toggle({ owner: { profileId }, number }: FoundPhone) {
		if (chosen.get(profileId) === number) chosen.delete(profileId);
		else chosen.set(profileId, number);
	}

	/** For all that have none yet. */
	function useForAll(code: string) {
		for (const { owner } of codeless)
			if (!isCode(codes.get(owner.profileId) ?? ""))
				codes.set(owner.profileId, code);
	}

	async function save() {
		if (codeless.length > 0 && !asking) {
			asking = true;
			return;
		}
		if (saving) return;
		saving = true;
		const count = picked.length;
		try {
			await savePhones(
				picked.map(({ owner, number }) => {
					const code = codes.get(owner.profileId) ?? "";
					return {
						owner,
						number: isCode(code)
							? withCode({ number, code })
							: number,
					};
				}),
			);
			toast.success(t("added.phones.savedCount", { count }));
			// What he left out stays out.
			look({ tick: false });
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.phones.saveFailed"), error });
		} finally {
			saving = false;
		}
	}

	const without = $derived(
		codeless.filter(
			({ owner }) => !isCode(codes.get(owner.profileId) ?? ""),
		).length,
	);
</script>

{#snippet person({ owner }: FoundPhone)}
	<UserAvatar
		mediaHash={owner.photo}
		profileId={owner.profileId}
		class="size-12 shrink-0 overflow-hidden rounded-full"
	/>
{/snippet}

{#if found === null}
	<Spinner class="mx-auto my-8 size-8" />
{:else if asking}
	<div class="flex flex-col gap-1">
		<h2 class="text-lg font-semibold">{t("added.phones.whichCodes")}</h2>
		<p class="text-sm text-muted-foreground">
			{t("added.phones.codesNote", { count: codeless.length })}
		</p>
	</div>
	{#if offers.length > 0}
		<div class="flex flex-wrap items-center gap-2">
			<span class="text-sm text-muted-foreground">
				{t("added.phones.forAll")}
			</span>
			{#each offers as code (code)}
				<Button
					variant="secondary"
					class="h-11 rounded-full px-4"
					disabled={without === 0}
					onclick={() => useForAll(code)}
				>
					+{code}
				</Button>
			{/each}
		</div>
	{/if}
	<ul class="flex flex-col">
		{#each codeless as one (one.owner.profileId)}
			{@const { profileId, name } = one.owner}
			{@const code = codes.get(profileId) ?? ""}
			<li class="flex min-h-19 items-center gap-3 border-b py-2">
				{@render person(one)}
				<span class="flex min-w-0 flex-1 flex-col" translate="no">
					<span class="truncate font-medium">
						{name || t("common.someone")}
					</span>
					<span class="truncate">
						{showNumber(
							isCode(code)
								? withCode({ number: one.number, code })
								: one.number,
						)}
					</span>
				</span>
				<CodeField
					bind:code={
						() => code,
						(typed: string) => codes.set(profileId, typed)
					}
					label={t("added.phones.codeOf", {
						name: name || t("common.someone"),
					})}
				/>
			</li>
		{/each}
	</ul>
	<div class="flex flex-col gap-2">
		<Button size="lg" disabled={saving} onclick={() => void save()}>
			{without === 0
				? t("added.phones.saveCount", { count: picked.length })
				: t("added.phones.saveWithout", { count: without })}
		</Button>
		<Button variant="secondary" size="lg" onclick={() => (asking = false)}>
			{t("added.phones.back")}
		</Button>
	</div>
{:else}
	<div class="flex flex-col gap-1">
		<h2 class="text-lg font-semibold" role="status">
			{t("added.phones.found", { count: found.length })}
		</h2>
		<p class="text-sm text-muted-foreground">
			{t("added.phones.foundNote", { chats: formatInteger(chats) })}
			{#if !complete}{t("added.phones.notComplete")}{/if}
		</p>
	</div>
	{#if found.length > 0}
		<div class="flex flex-col">
			{#each found as one (`${one.owner.profileId} ${one.number}`)}
				{@const on = chosen.get(one.owner.profileId) === one.number}
				<button
					type="button"
					role="checkbox"
					aria-checked={on}
					onclick={() => toggle(one)}
					class="flex min-h-21 w-full items-center gap-3 border-b py-2.5 text-start"
				>
					{@render person(one)}
					<span class="flex min-w-0 flex-1 flex-col gap-0.5">
						<span class="truncate font-semibold" translate="no">
							{one.owner.name || t("common.someone")}
						</span>
						<span translate="no">{showNumber(one.number)}</span>
						<span
							class="line-clamp-2 text-sm wrap-break-word text-muted-foreground"
							translate="no"
						>
							“{one.quote}”
						</span>
						{#if one.saved !== null}
							<span class="text-sm text-primary">
								{t("added.phones.replaces", {
									number: showNumber(one.saved),
								})}
							</span>
						{:else if !one.sure}
							<span class="text-sm text-primary">
								{t("added.phones.unsure")}
							</span>
						{/if}
					</span>
					<span
						aria-hidden="true"
						class={[
							"grid size-6.5 shrink-0 place-items-center rounded-full",
							on
								? "bg-primary text-primary-foreground"
								: "border-2 border-muted-foreground/60",
						]}
					>
						{#if on}<CheckIcon weight="bold" class="size-4" />{/if}
					</span>
				</button>
			{/each}
		</div>
		<Button
			size="lg"
			disabled={picked.length === 0 || saving}
			onclick={() => void save()}
		>
			{t("added.phones.saveCount", { count: picked.length })}
		</Button>
	{/if}
	<p class="text-sm text-muted-foreground">{t("added.phones.private")}</p>
{/if}
