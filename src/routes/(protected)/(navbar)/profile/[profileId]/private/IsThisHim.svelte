<script lang="ts">
	import { toast } from "svelte-sonner";

	import { signedInProfileIdSnapshot } from "#lib/api/current-session.ts";
	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { noted, passOver } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { type Reach, samePerson } from "#lib/meets/same.ts";
	import { phoneOf, sentBy } from "#lib/phones/phones.svelte.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { accountsOf } from "#lib/socials/socials.svelte.ts";
	import { profileOfPerson } from "./status-profile";

	/** Someone from the journal comes back with another profile. */
	let { profile }: { profile: Profile } = $props();

	const { profileId } = $derived(profile);
	const known = $derived(privateHistory.person(profileId));
	const reach = $derived.by<Reach>(() => {
		const ourProfileId = signedInProfileIdSnapshot();
		return {
			numbers: [
				phoneOf(profileId),
				...(ourProfileId === null
					? []
					: sentBy({ profileId, ourProfileId }).map(
							({ number }) => number,
						)),
			].filter((number) => number !== null),
			accounts: accountsOf(profileId),
		};
	});
	const same = $derived(
		samePerson(
			reach,
			privateHistory.people
				.filter(({ id }) => id !== known?.id)
				.map((person) => {
					const phone =
						person.phone ||
						(person.profileId === null
							? null
							: phoneOf(person.profileId));
					return {
						person,
						numbers: phone ? [phone] : [],
						accounts:
							person.profileId === null
								? []
								: accountsOf(person.profileId),
					};
				}),
		),
	);
	const id = $derived(`same:${same?.id}`);
	const asks = $derived(
		same !== null && noted(profileId).passed?.includes(id) !== true,
	);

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
</script>

{#if asks && same !== null}
	<section
		class="mt-4 flex flex-col gap-3 rounded-3xl bg-primary/15 p-4"
		data-slot="is-this-him"
	>
		<div class="flex items-center gap-3 font-semibold">
			<PersonPhoto name={same.name} photo={same.photo} own={same} />
			{t("added.meets.same.title", {
				name: nameOfPerson(same) || t("added.private.with.unnamed"),
			})}
		</div>
		<div class="grid grid-cols-2 gap-2">
			<Button
				size="lg"
				disabled={busy}
				onclick={() =>
					void run(() =>
						privateHistory.linkFromProfile({
							personId: same.id,
							profile: profileOfPerson(profile),
						}),
					)}
			>
				{t("added.meets.ask.yes")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				disabled={busy}
				onclick={() =>
					void run(() => passOver(profileOfPerson(profile), [id]))}
			>
				{t("added.chatDetails.no.no")}
			</Button>
		</div>
	</section>
{/if}
