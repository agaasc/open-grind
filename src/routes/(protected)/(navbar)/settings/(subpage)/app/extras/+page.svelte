<script lang="ts">
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Switch } from "#lib/components/ui/switch/index.ts";
	import { applyFastMode, startOver } from "#lib/extras/apply.ts";
	import {
		extra,
		extrasChoice,
		isOriginal,
		setExtra,
		setOriginal,
	} from "#lib/extras/extras.svelte.ts";
	import {
		type ExtraId,
		extraGroups,
		neededBy,
		needsOf,
	} from "#lib/extras/model.ts";
	import { missingForLocalNotices } from "#lib/push/local-notices.ts";
	import { formatList } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";

	const original = $derived(isOriginal());
	/** Asked before others go with it. */
	let leaving = $state<ExtraId | null>(null);
	let asking = $state(false);
	let restarting = $state(false);
	/** iOS is being asked for what the local notifications need. */
	let asked = $state(false);

	const others = $derived(
		leaving === null
			? ""
			: formatList(
					neededBy(leaving, extrasChoice()).map((id) =>
						t(`added.extras.names.${id}`),
					),
				),
	);

	function change(id: ExtraId, on: boolean) {
		if (!on && neededBy(id, extrasChoice()).length > 0) {
			leaving = id;
			return;
		}
		set(id, on);
	}

	async function askForNotices() {
		asked = true;
		try {
			const missing = await missingForLocalNotices();
			if (missing === null) setExtra("localNotices", true);
			else
				toast.error(
					t(
						missing === "notices"
							? "added.keepAlive.noNotices"
							: "added.keepAlive.noLocation",
					),
				);
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: t("settings.setting.errors.saveFailed"),
				error,
			});
		} finally {
			asked = false;
		}
	}

	function set(id: ExtraId, on: boolean) {
		if (id === "localNotices" && on) {
			if (!asked) void askForNotices();
			return;
		}
		setExtra(id, on);
		if (id === "fastMode") applyFastMode();
	}

	function about(id: ExtraId): string {
		const needed = needsOf(id);
		return needed === undefined || id === "localNotices"
			? t(`added.extras.about.${id}` as "added.extras.about.city")
			: t("added.extras.needs", {
					name: t(`added.extras.names.${needed}`),
				});
	}

	async function changeOriginal() {
		restarting = true;
		setOriginal(!original);
		await startOver();
	}
</script>

{#snippet row({
	id,
	title,
	description,
	checked,
	onchange,
	disabled = false,
}: {
	id: string;
	title: string;
	description: string;
	checked: boolean;
	onchange: (on: boolean) => void;
	disabled?: boolean;
})}
	<label
		for={id}
		class={[
			"flex min-h-15 items-center gap-3.5 py-2.5",
			{ "opacity-60": disabled },
		]}
	>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="font-medium">{title}</span>
			<span class="text-sm text-muted-foreground">{description}</span>
		</span>
		<Switch
			{id}
			{disabled}
			aria-label={title}
			bind:checked={() => checked, onchange}
		/>
	</label>
{/snippet}

<section
	data-slot="original-switch"
	class={[
		"rounded-3xl border-[1.5px] bg-card px-4 py-1",
		{ "border-primary": original },
	]}
>
	{@render row({
		id: "extra-original",
		title: t("added.extras.original.title"),
		description: original
			? t("added.extras.original.on")
			: t("added.extras.original.description"),
		checked: original,
		onchange: () => (asking = true),
		disabled: restarting,
	})}
</section>
{#each extraGroups as { id: group, extras } (group)}
	<section class="flex flex-col gap-2" data-slot="extras-group">
		<h2 class="px-1 text-sm font-medium text-muted-foreground">
			{t(`added.extras.groups.${group}`)}
		</h2>
		<div class="divide-y rounded-3xl bg-card px-4">
			{#each extras as id (id)}
				{@render row({
					id: `extra-${id}`,
					title: t(`added.extras.names.${id}`),
					description: about(id),
					checked: extra(id),
					onchange: (on) => change(id, on),
					disabled: original,
				})}
			{/each}
		</div>
	</section>
{/each}
<p class="px-1 text-sm text-muted-foreground">{t("added.extras.note")}</p>

<AlertDialog.Root
	bind:open={() => leaving !== null, (open) => !open && (leaving = null)}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.extras.turnOff", {
					name: leaving ? t(`added.extras.names.${leaving}`) : "",
				})}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.extras.turnOffDescription", { others })}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action
				onclick={() => {
					if (leaving !== null) set(leaving, false);
					leaving = null;
				}}
			>
				{t("added.extras.turnOffBoth")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>

<AlertDialog.Root bind:open={asking}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{original
					? t("added.extras.original.back")
					: t("added.extras.original.ask")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{original
					? t("added.extras.original.backDescription")
					: t("added.extras.original.askDescription")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action onclick={() => void changeOriginal()}>
				{original
					? t("added.extras.original.backConfirm")
					: t("added.extras.original.confirm")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
