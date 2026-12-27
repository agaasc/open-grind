<script lang="ts">
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Looks } from "#lib/moods/model.ts";
	import type { WearResult } from "#lib/moods/wear.ts";
	import { bannedTermsDetail } from "../profile/banned-terms";

	let {
		result,
		onKeep,
		onBack,
	}: {
		result: { mood: string; outcome: WearResult } | null;
		onKeep: () => void;
		onBack: (before: Looks) => void;
	} = $props();

	const problems = $derived.by((): string[] => {
		if (result === null) return [];
		const { texts, photos } = result.outcome;
		const found: string[] = [];
		if (!texts.ok) {
			found.push(
				texts.rejected === null
					? t("added.moods.result.textsFailed")
					: t("added.moods.result.textsRefused"),
			);
			if (texts.rejected !== null && texts.rejected.length > 0)
				found.push(bannedTermsDetail(texts.rejected));
		}
		if (!photos.ok) found.push(t("added.moods.result.photosFailed"));
		if (photos.gone > 0)
			found.push(t("added.moods.result.gone", { count: photos.gone }));
		if (photos.refused > 0)
			found.push(
				t("added.moods.result.refusedPhotos", {
					count: photos.refused,
				}),
			);
		if (photos.ok && photos.inReview > 0)
			found.push(
				t("added.moods.result.inReview", { count: photos.inReview }),
			);
		return found;
	});
	const nothingWorn = $derived(
		result !== null &&
			!result.outcome.texts.ok &&
			!result.outcome.photos.ok,
	);
</script>

<AlertDialog.Root
	bind:open={() => result !== null, (open) => !open && onKeep()}
>
	<AlertDialog.Content data-slot="mood-result">
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t(
					nothingWorn
						? "added.moods.result.refused"
						: "added.moods.result.partly",
					{ name: result?.mood ?? "" },
				)}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{#each problems as problem (problem)}
					<span class="mt-2 block">{problem}</span>
				{/each}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<Button
				size="lg"
				variant="secondary"
				onclick={() => result && onBack(result.outcome.before)}
			>
				{t("added.moods.result.back")}
			</Button>
			<Button size="lg" onclick={onKeep}>
				{t("added.moods.result.keep")}
			</Button>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
