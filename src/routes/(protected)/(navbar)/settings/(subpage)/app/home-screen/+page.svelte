<script lang="ts">
	import ImageIcon from "phosphor-svelte/lib/ImageIcon";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		addHomeScreenIcon,
		base64Of,
		homeScreenPairs,
		iconFromPhoto,
		LONGEST_HOME_SCREEN_NAME,
	} from "#lib/platform/home-screen.ts";

	const OWN = "own";

	let chosen = $state<string>(homeScreenPairs[0].id);
	let ownName = $state("");
	let ownPicture = $state<string | null>(null);
	let busy = $state(false);

	const icon = $derived.by(() => {
		const pair = homeScreenPairs.find(({ id }) => id === chosen);
		if (pair) return { name: pair.name, picture: { preset: pair.id } };
		const name = ownName.trim();
		if (name === "" || ownPicture === null) return null;
		return { name, picture: { own: base64Of(ownPicture) } };
	});

	async function add() {
		if (icon === null) return;
		busy = true;
		try {
			await addHomeScreenIcon(icon);
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.homeScreen.failed"), error });
		} finally {
			busy = false;
		}
	}

	async function pick(input: HTMLInputElement) {
		const [file] = input.files ?? [];
		input.value = "";
		if (!file) return;
		try {
			ownPicture = await iconFromPhoto(file);
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: t("added.homeScreen.pictureFailed"),
				error,
			});
		}
	}

	const steps = $derived([
		t("added.homeScreen.steps.allow"),
		t("added.homeScreen.steps.install"),
		t("added.homeScreen.steps.hide"),
	]);
</script>

{#snippet choice({
	id,
	name,
	picture,
}: {
	id: string;
	name: string;
	picture: string | null;
})}
	<button
		type="button"
		aria-pressed={chosen === id}
		onclick={() => (chosen = id)}
		class="group flex flex-col items-center gap-1.5 rounded-lg p-1 text-xs aria-pressed:text-primary"
	>
		<span
			class="rounded-[1.1rem] border-2 border-transparent p-0.5 group-aria-pressed:border-primary"
		>
			{#if picture === null}
				<span
					class="grid size-16 place-items-center rounded-[0.9rem] bg-muted"
				>
					<ImageIcon class="size-7" />
				</span>
			{:else}
				<img
					src={picture}
					alt=""
					width="64"
					height="64"
					class="size-16 rounded-[0.9rem]"
				/>
			{/if}
		</span>
		{name}
	</button>
{/snippet}

<p class="px-4 text-sm text-muted-foreground">
	{t("added.homeScreen.description")}
</p>
<div
	role="group"
	aria-label={t("added.homeScreen.title")}
	class="grid grid-cols-4 gap-y-2"
>
	{#each homeScreenPairs as pair (pair.id)}
		{@render choice(pair)}
	{/each}
	{@render choice({
		id: OWN,
		name: ownName.trim() || t("added.homeScreen.own"),
		picture: ownPicture,
	})}
</div>
{#if chosen === OWN}
	<section class="flex flex-col gap-3 rounded-2xl border p-4">
		<Input
			bind:value={ownName}
			maxlength={LONGEST_HOME_SCREEN_NAME}
			aria-label={t("added.homeScreen.name")}
			placeholder={t("added.homeScreen.name")}
			autocomplete="off"
		/>
		<label
			class="flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-secondary px-4 text-sm font-medium has-focus-visible:ring-2"
		>
			{t("added.homeScreen.photo")}
			<input
				type="file"
				accept="image/*"
				class="sr-only"
				onchange={({ currentTarget }) => void pick(currentTarget)}
			/>
		</label>
	</section>
{/if}
<Button
	size="lg"
	aria-busy={busy}
	disabled={busy || icon === null}
	onclick={add}
>
	{t("added.homeScreen.add")}
</Button>
<ol
	class="flex list-decimal flex-col gap-2 rounded-2xl border py-4 ps-9 pe-4 text-sm"
>
	{#each steps as step (step)}
		<li>{step}</li>
	{/each}
</ol>
<p class="px-4 text-sm text-muted-foreground">
	{t("added.homeScreen.limits")}
</p>
