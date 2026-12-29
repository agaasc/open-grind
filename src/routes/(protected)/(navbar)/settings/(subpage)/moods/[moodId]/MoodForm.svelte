<script lang="ts">
	import { goto } from "$app/navigation";
	import EyeIcon from "phosphor-svelte/lib/EyeIcon";
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { isTagKeyOfferedNow } from "#lib/api/feature-flags-state.svelte.ts";
	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import TextField from "#lib/components/fields/TextField.svelte";
	import AgeFilter from "#lib/components/filters/age/AgeFilterField.svelte";
	import PositionFilter from "#lib/components/filters/position/PositionFilterField.svelte";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { guardUnsavedChanges } from "#lib/components/shared/unsaved-changes-guard.svelte.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		type Profile,
		PROFILE_PHOTO_AWAITING_REVIEW,
	} from "#lib/model/users/profiles.ts";
	import {
		gridFor,
		LONGEST_MOOD_NAME,
		type Looks,
		type Mood,
	} from "#lib/moods/model.ts";
	import { deleteMood, saveMood } from "#lib/moods/moods.svelte.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";
	import { bottomChrome } from "#lib/util/screen-chrome.svelte.ts";
	import type { ProfileTagsResponse } from "#lib/model/users/tags.ts";
	import ComboField from "../../profile/fields/ComboField.svelte";
	import MultiSelectField from "../../profile/fields/MultiSelectField.svelte";
	import SelectField from "../../profile/fields/SelectField.svelte";
	import {
		buildTagOptions,
		fieldLimits,
		lookingForOptions,
		maxProfileTags,
		positionOptions,
	} from "../../profile/options";
	import ProfileFormSection from "../../profile/ProfileFormSection.svelte";
	import ProfilePicturesUpload from "../../profile/ProfilePicturesUpload.svelte";
	import MoodPreview from "../MoodPreview.svelte";

	let {
		current,
		profile,
		tags,
		saved,
		ourProfileId,
	}: {
		current: Looks;
		profile: Profile;
		tags: ProfileTagsResponse;
		saved: Mood | null;
		ourProfileId: number;
	} = $props();

	const { options: tagOptions, resolveLabel: resolveTagLabel } = untrack(() =>
		buildTagOptions({ tags, isOffered: isTagKeyOfferedNow }),
	);

	const formOf = ({ photos, ...looks }: Looks) => ({
		displayName: looks.displayName,
		aboutMe: looks.aboutMe,
		sexualPosition: looks.sexualPosition,
		lookingFor: [...looks.lookingFor],
		profileTags: looks.profileTags.filter(isTagKeyOfferedNow),
		medias: photos.map((mediaHash) => ({
			mediaHash,
			pending: profile.medias.some(
				(media) =>
					media.mediaHash === mediaHash &&
					media.state === PROFILE_PHOTO_AWAITING_REVIEW,
			),
		})),
	});

	let form = $state(
		untrack(() => ({
			name: saved?.name ?? "",
			gridOn: saved === null || saved.grid !== undefined,
			grid: saved?.grid ?? gridFor((saved ?? current).sexualPosition),
			...formOf(saved ?? current),
		})),
	);
	let removed = $state<string[]>([]);
	let saving = $state(false);
	let deleting = $state(false);

	const initial = untrack(() => $state.snapshot(form));
	const dirty = $derived(
		removed.length > 0 || !deepEqual($state.snapshot(form), initial),
	);
	const valid = $derived(
		form.name.trim() !== "" && form.aboutMe.length <= fieldLimits.aboutMe,
	);

	guardUnsavedChanges(() => dirty && !saving);

	async function leaveAfter(work: () => Promise<void>, failure: string) {
		saving = true;
		try {
			await work();
			await goto("/settings/moods");
		} catch (error) {
			console.error(error);
			showErrorToast({ label: failure, error });
			saving = false;
		}
	}

	/** As it stands in the form, saved or not. */
	function written(): Mood {
		const {
			name,
			medias: chosen,
			gridOn,
			grid,
			...looks
		} = $state.snapshot(form);
		return {
			...looks,
			id: saved?.id ?? crypto.randomUUID(),
			name: name.trim(),
			...(gridOn && { grid }),
			// What only a whole profile has cannot be edited here.
			...(saved?.rest && { rest: saved.rest }),
			...(saved?.copies && { copies: saved.copies }),
			photos: chosen
				.map(({ mediaHash }) => mediaHash)
				.filter((hash) => !removed.includes(hash)),
		};
	}

	let previewing = $state(false);
	let seen = $state.raw<Mood | null>(null);

	const save = () =>
		leaveAfter(async () => {
			await saveMood({ profileId: ourProfileId, mood: written() });
			toast.success(
				t(saved === null ? "added.moods.added" : "added.moods.saved"),
			);
		}, t("added.moods.saveFailed"));

	const remove = () =>
		leaveAfter(async () => {
			if (saved !== null)
				await deleteMood({ profileId: ourProfileId, id: saved.id });
		}, t("added.moods.saveFailed"));
</script>

<form
	data-slot="mood-form"
	class="flex grow flex-col gap-6"
	onsubmit={(event) => {
		event.preventDefault();
		if (valid && !saving) void save();
	}}
>
	<fieldset disabled={saving} class="contents">
		<div class="flex flex-col gap-1.5">
			<TextField
				label={t("added.moods.name")}
				bind:value={form.name}
				maxLength={LONGEST_MOOD_NAME}
				placeholder={t("added.moods.namePlaceholder")}
			/>
			<p class="px-1 text-sm text-muted-foreground">
				{t("added.moods.nameNote")}
			</p>
		</div>
		<div class="flex flex-col gap-1.5">
			<TextField
				label={t("added.moods.onGrindr")}
				bind:value={form.displayName}
				maxLength={fieldLimits.displayName}
				placeholder={t("settings.profile.placeholders.displayName")}
			/>
			<p class="px-1 text-sm text-muted-foreground">
				{t("added.moods.profileNameNote")}
			</p>
		</div>
		<ProfileFormSection title={t("settings.profile.sections.photos")}>
			<p class="px-1 text-sm text-muted-foreground">
				{t("added.moods.photosTitle")}
			</p>
			<ProfilePicturesUpload
				bind:medias={form.medias}
				bind:removed
				{ourProfileId}
				disabled={saving}
			/>
			<p class="px-1 text-sm text-muted-foreground">
				{t("added.moods.photosHint")}
			</p>
		</ProfileFormSection>
		<ProfileFormSection title={t("settings.profile.sections.about")}>
			<MultilineField
				label={t("settings.profile.fields.aboutMe")}
				bind:value={form.aboutMe}
				maxLength={fieldLimits.aboutMe}
				placeholder={t("settings.profile.placeholders.aboutMe")}
			/>
			<SelectField
				label={t("settings.profile.fields.position")}
				bind:value={form.sexualPosition}
				options={positionOptions}
			/>
			<MultiSelectField
				label={t("settings.profile.fields.lookingFor")}
				bind:values={form.lookingFor}
				options={lookingForOptions}
			/>
			<ComboField
				label={t("settings.profile.fields.tags")}
				bind:values={form.profileTags}
				options={tagOptions}
				resolveLabel={resolveTagLabel}
				max={maxProfileTags}
				searchPlaceholder={t("common.tags.searchPlaceholder")}
			/>
		</ProfileFormSection>
		<ProfileFormSection title={t("added.moods.grid.title")}>
			<SwitchField
				title={t("added.moods.grid.on")}
				description={t("added.moods.grid.description")}
				bind:checked={form.gridOn}
			/>
			{#if form.gridOn}
				<PositionFilter
					bind:checked={form.grid.positionEnabled}
					bind:value={form.grid.positions}
				/>
				<AgeFilter
					bind:checked={form.grid.ageEnabled}
					bind:value={form.grid.age}
				/>
			{/if}
		</ProfileFormSection>
		<div class="flex flex-col gap-2">
			<Button
				type="button"
				size="lg"
				variant="secondary"
				onclick={() => {
					removed = [];
					Object.assign(form, formOf(current));
				}}
			>
				{t("added.moods.fromProfile")}
			</Button>
			{#if saved !== null}
				<Button
					type="button"
					size="lg"
					variant="destructive"
					onclick={() => (deleting = true)}
				>
					{t("added.moods.delete")}
				</Button>
			{/if}
		</div>
		<div
			class="sticky bottom-[calc(var(--content-pb)+var(--bar-content-gap))] z-10 -mx-4 mt-auto -mb-18 flex gap-2.5 px-4 pb-3"
			data-slot="save-changes-bar"
			{@attach bottomChrome}
		>
			<Button
				type="button"
				size="lg"
				variant="secondary"
				class="flex-1"
				onclick={() => {
					seen = written();
					previewing = true;
				}}
			>
				<EyeIcon weight="bold" class="size-5" />
				{t("added.moods.view.open")}
			</Button>
			<Button
				type="submit"
				size="lg"
				class="flex-1"
				aria-busy={saving}
				disabled={saving || !valid}
			>
				{t("added.moods.save")}
			</Button>
		</div>
	</fieldset>
</form>

{#if seen !== null}
	<MoodPreview
		bind:open={previewing}
		mood={seen}
		{profile}
		tagLabel={resolveTagLabel}
		onedit={() => (previewing = false)}
		main={valid
			? {
					label: t("added.moods.save"),
					onclick: () => {
						previewing = false;
						void save();
					},
				}
			: undefined}
	/>
{/if}

<AlertDialog.Root bind:open={deleting}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.moods.deleteDialog.title", {
					name: saved?.name ?? "",
				})}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.moods.deleteDialog.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action
				variant="destructive"
				onclick={() => {
					deleting = false;
					void remove();
				}}
			>
				{t("common.actions.delete")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
