<script lang="ts">
	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import {
		type Contact,
		contactsOf,
		foundOn,
		sinceFor,
	} from "#lib/health/contacts.ts";
	import { saveHealth } from "#lib/health/health.svelte.ts";
	import type { TestDay, WithId } from "#lib/health/model.ts";
	import { testName } from "#lib/health/names.svelte.ts";
	import { longDay } from "#lib/health/who.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { faces } from "#lib/meets/people.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import HealthSheet from "./HealthSheet.svelte";

	let { test, open = $bindable() }: { test: WithId<TestDay>; open: boolean } =
		$props();

	const face = faces();
	const contacts = $derived(
		contactsOf({ test, meetings: privateHistory.meetings }),
	);
	const groups = $derived([
		{ title: null, list: contacts.filter(({ informed }) => !informed) },
		{
			title: t("added.health.inform.informed"),
			list: contacts.filter(({ informed }) => informed),
		},
	]);

	function toggle({ id, informed }: Contact) {
		const { id: day, ...item } = test;
		act(
			saveHealth(
				{
					...item,
					informed: informed
						? item.informed.filter((one) => one !== id)
						: [...item.informed, id],
				},
				day,
			),
		);
	}
	const sinceText = (infection: Parameters<typeof sinceFor>[1]) => {
		const since = sinceFor(test, infection);
		if (since !== null)
			return t("added.health.inform.since", { date: longDay(since) });
		return t(
			infection === "syphilis"
				? "added.health.inform.stage"
				: "added.health.inform.doctor",
		);
	};
</script>

<HealthSheet bind:open title={t("added.health.inform.title")}>
	{#each foundOn(test) as infection (infection)}
		<div class="rounded-2xl bg-red-400/15 px-4 py-3">
			<h3 class="font-semibold">{testName(infection)}</h3>
			<p class="text-sm text-muted-foreground">{sinceText(infection)}</p>
		</div>
	{/each}
	{#if !privateHistory.loaded}
		<Button
			size="lg"
			onclick={() => act(privateHistory.show({ marks: false }))}
		>
			{t("added.health.inform.unlock")}
		</Button>
	{:else if contacts.length === 0}
		<p class="py-4 text-center text-muted-foreground">
			{t("added.health.inform.nobody")}
		</p>
	{:else}
		{#each groups as { title, list } (title)}
			{#if list.length > 0}
				{#if title !== null}
					<h3 class="px-1 text-sm font-semibold">{title}</h3>
				{/if}
				<ul class="flex flex-col gap-3">
					{#each list as contact (contact.id)}
						{@const person =
							contact.person === null
								? null
								: privateHistory.personById(contact.person)}
						{@const { name, photo } = face({
							person,
							profileId: person?.profileId ?? null,
						})}
						<li class="flex items-center gap-3">
							<PersonPhoto
								{name}
								{photo}
								own={person}
								class="size-12"
							/>
							<div class="min-w-0 flex-1">
								<p class="truncate font-semibold">
									{name || t("added.health.inform.someone")}
								</p>
								<p class="text-sm text-muted-foreground">
									{[
										longDay(contact.at),
										...(contact.bareback
											? [
													t(
														"added.health.inform.bareback",
													),
												]
											: []),
										...(contact.person === null
											? [t("added.health.inform.noName")]
											: []),
									].join(", ")}
								</p>
							</div>
							<Button
								variant={contact.informed
									? "secondary"
									: "default"}
								aria-pressed={contact.informed}
								onclick={() => toggle(contact)}
							>
								{t(
									contact.informed
										? "added.health.inform.informed"
										: "added.health.inform.mark",
								)}
							</Button>
						</li>
					{/each}
				</ul>
			{/if}
		{/each}
	{/if}
</HealthSheet>
