<script lang="ts">
	import { page } from "$app/state";
	import AddressBookIcon from "phosphor-svelte/lib/AddressBookIcon";
	import MagnifyingGlassIcon from "phosphor-svelte/lib/MagnifyingGlassIcon";
	import { onMount } from "svelte";

	import PhoneSheet from "#lib/components/phones/PhoneSheet.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import { contactsOffered } from "#lib/phones/contacts.ts";
	import { cleanNumber, isNumber, showNumber } from "#lib/phones/number.ts";
	import { phoneOf, sentBy } from "#lib/phones/phones.svelte.ts";
	import type { Person } from "#lib/private-history/model.ts";

	let {
		person,
		onsave,
	}: { person: Person; onsave: (phone: string) => Promise<void> } = $props();

	const labelId = $props.id();

	let open = $state(false);
	let fromContacts = $state(false);

	onMount(() => {
		oldChats.load().catch((error: unknown) => console.error(error));
	});

	/** An old one may have been typed with words beside it. */
	const show = (phone: string) =>
		isNumber(cleanNumber(phone)) && !/\p{L}/u.test(phone)
			? showNumber(cleanNumber(phone))
			: phone;

	const sent = () =>
		person.profileId === null
			? []
			: sentBy({
					profileId: person.profileId,
					ourProfileId: (page.data as { ourProfileId: number })
						.ourProfileId,
				});
	const onProfile = $derived(
		person.profileId === null ? null : phoneOf(person.profileId),
	);
	const number = $derived(person.phone || (onProfile ?? ""));

	function choose({ contacts }: { contacts: boolean }) {
		fromContacts = contacts;
		open = true;
	}
</script>

<div class="flex flex-col gap-2" data-slot="person-phone">
	<span id={labelId} class="text-sm font-medium">
		{t("added.private.person.phone")}
	</span>
	<button
		type="button"
		aria-describedby={labelId}
		onclick={() => choose({ contacts: false })}
		class={[
			"min-h-11 truncate rounded-3xl bg-input/50 px-3 text-start",
			number === "" && "text-muted-foreground",
		]}
		translate="no"
	>
		{number === "" ? t("added.phones.add") : show(number)}
	</button>
	{#if contactsOffered()}
		<Button
			variant="secondary"
			size="lg"
			onclick={() => choose({ contacts: true })}
		>
			<AddressBookIcon class="size-5" />
			{t("added.phones.contacts")}
		</Button>
	{/if}
	{#if number === "" && sent().length > 0}
		<Button
			variant="secondary"
			size="lg"
			onclick={() => choose({ contacts: false })}
		>
			<MagnifyingGlassIcon class="size-5" />
			{t("added.phones.findInChat")}
		</Button>
	{/if}
	{#if person.phone !== ""}
		<Button variant="ghost" onclick={() => void onsave("")}>
			{t("added.phones.remove")}
		</Button>
	{/if}
</div>

<PhoneSheet
	bind:open
	name={person.name}
	current={number === "" ? null : number}
	{sent}
	{fromContacts}
	onsave={async (phone) => {
		await onsave(phone);
		return true;
	}}
/>
