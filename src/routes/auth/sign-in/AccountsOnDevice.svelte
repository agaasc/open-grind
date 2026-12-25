<script lang="ts">
	import { onMount } from "svelte";

	import {
		type OtherAccount,
		otherAccounts,
		switchAccount,
		wasCancelled,
	} from "#lib/accounts/accounts.ts";
	import { showErrorToast } from "#lib/api/error-toast.ts";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { t } from "#lib/i18n/index.ts";

	let accounts = $state.raw<OtherAccount[]>([]);
	let switchingTo = $state<number | null>(null);

	onMount(() => {
		otherAccounts()
			.then((found) => (accounts = found))
			.catch(console.error);
	});

	async function continueAs(profileId: number) {
		switchingTo = profileId;
		try {
			await switchAccount({ to: profileId, current: null });
		} catch (error) {
			if (!wasCancelled(error)) {
				console.error(error);
				showErrorToast({ label: t("added.accounts.failed"), error });
			}
			switchingTo = null;
		}
	}
</script>

{#if accounts.length > 0}
	<section
		aria-label={t("added.accounts.onDevice")}
		class="mx-auto flex w-full max-w-sm flex-col gap-2"
	>
		{#each accounts as { profileId, name, photo } (profileId)}
			<Button
				size="lg"
				variant="secondary"
				class="h-14 justify-start"
				disabled={switchingTo !== null}
				aria-busy={switchingTo === profileId}
				onclick={() => void continueAs(profileId)}
			>
				{#if switchingTo === profileId}
					<Spinner />
				{:else}
					<UserAvatar
						mediaHash={photo}
						own
						class="size-9 *:rounded-full"
						size="md"
					/>
				{/if}
				<span class="truncate">
					{t("added.accounts.continueAs", {
						name:
							name ??
							t("added.accounts.unnamed", {
								id: String(profileId),
							}),
					})}
				</span>
			</Button>
		{/each}
	</section>
{/if}
