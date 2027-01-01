<script lang="ts">
	import { toast } from "svelte-sonner";

	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import {
		assistant,
		assistantThere,
		changeAssistant,
	} from "#lib/health/health.svelte.ts";
	import { quickLog } from "#lib/health/quick-log.ts";
	import { t } from "#lib/i18n/index.ts";
	import HealthSheet from "../HealthSheet.svelte";
	import Row from "../Row.svelte";
	import Rows from "../Rows.svelte";
	import SwitchRow from "../SwitchRow.svelte";
	import PrepareSheet from "./PrepareSheet.svelte";

	/** Everything that can be added to Health. */
	let {
		open = $bindable(),
		onmedicine,
		ontest,
	}: {
		open: boolean;
		onmedicine: () => void;
		ontest: () => void;
	} = $props();

	const HOUR = 60 * 60_000;
	const TIMES = ["now", "hourAgo", "lastNight"] as const;
	let time = $state<(typeof TIMES)[number]>("now");
	let preparing = $state(false);
	$effect(() => {
		if (open) time = "now";
	});

	function when(): number {
		const at = new Date();
		if (time === "hourAgo") at.setTime(at.getTime() - HOUR);
		if (time === "lastNight") {
			at.setDate(at.getDate() - 1);
			at.setHours(23, 0);
		}
		return at.setSeconds(0, 0);
	}
	function log(condom: boolean) {
		const at = when();
		open = false;
		act(
			quickLog({ condom, at }).then(() => {
				toast.success(t("added.health.bottom.logged"));
			}),
		);
	}
	const then = (next: () => void) => () => {
		open = false;
		next();
	};
</script>

<HealthSheet bind:open title={t("added.health.bottom.add")}>
	<section class="flex flex-col gap-2.5" data-slot="quick-log">
		<h3 class="px-1 text-sm font-semibold">
			{t("added.health.bottom.quick")}
		</h3>
		<ChoiceChips
			label={t("added.private.meeting.when")}
			options={TIMES.map((value) => ({
				value,
				name: t(`added.meets.stay.${value}`),
			}))}
			selected={[time]}
			onToggle={(next) => (time = next)}
		/>
		<div class="flex gap-2">
			<Button size="lg" class="flex-1" onclick={() => log(false)}>
				{t("added.health.bottom.bareback")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				class="flex-1"
				onclick={() => log(true)}
			>
				{t("added.health.bottom.condom")}
			</Button>
		</div>
	</section>
	<Rows>
		<Row
			label={t("added.health.medicine.new")}
			onclick={then(onmedicine)}
		/>
		<Row label={t("added.health.test.title")} onclick={then(ontest)} />
	</Rows>
	{#if assistantThere()}
		<section class="flex flex-col gap-2">
			<h3 class="px-1 text-sm font-semibold">
				{t("added.health.bottom.title")}
			</h3>
			<Rows>
				<SwitchRow
					label={t("added.health.bottom.use")}
					checked={assistant().on}
					onChange={(on) => act(changeAssistant({ on }))}
				/>
				<Row
					label={t("added.health.bottom.prepare")}
					onclick={then(() => (preparing = true))}
				/>
				<a
					href="/settings/bottoming"
					class="flex min-h-11 items-center font-medium"
				>
					{t("added.health.bottom.settings")}
				</a>
			</Rows>
		</section>
	{/if}
</HealthSheet>
<PrepareSheet bind:open={preparing} />
