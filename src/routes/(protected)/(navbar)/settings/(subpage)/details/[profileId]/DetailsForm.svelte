<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import ChatCircleIcon from "phosphor-svelte/lib/ChatCircleIcon";
	import { tick, untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		isTagKeyOfferedNow,
		isTribeOfferedNow,
	} from "#lib/api/feature-flags-state.svelte.ts";
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import PictureSheet from "#lib/components/details/PictureSheet.svelte";
	import Field from "#lib/components/fields/Field.svelte";
	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import TextField from "#lib/components/fields/TextField.svelte";
	import TastesSheet from "#lib/components/private-history/TastesSheet.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import SaveChangesBar from "#lib/components/shared/SaveChangesBar.svelte";
	import { guardUnsavedChanges } from "#lib/components/shared/unsaved-changes-guard.svelte.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { WheelPicker } from "#lib/components/ui/carousel/index.ts";
	import {
		giveDetails,
		givenTo,
		nameFor,
		nameFromChat,
		possibleNames,
	} from "#lib/details/details.svelte.ts";
	import { nameInProfile } from "#lib/details/find-name.ts";
	import {
		type DetailChanges,
		type DetailKey,
		MAX_NAME,
	} from "#lib/details/model.ts";
	import {
		type DetailValue,
		describeDetail,
		onGrindr,
	} from "#lib/details/fields.ts";
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { formatList } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Gender } from "#lib/model/users/genders.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import type { Pronoun } from "#lib/model/users/pronouns.ts";
	import type { ProfileTagsResponse } from "#lib/model/users/tags.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { accountsOf, setAccounts } from "#lib/socials/socials.svelte.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";
	import ComboField from "../../profile/fields/ComboField.svelte";
	import DateField from "../../profile/fields/DateField.svelte";
	import HeightField from "../../profile/fields/HeightField.svelte";
	import MultiSelectField from "../../profile/fields/MultiSelectField.svelte";
	import SelectField from "../../profile/fields/SelectField.svelte";
	import WeightField from "../../profile/fields/WeightField.svelte";
	import {
		ageRange,
		bodyTypeOptions,
		buildGenderOptions,
		buildPronounOptions,
		buildTagOptions,
		ethnicityOptions,
		healthOptions,
		hivOptions,
		lookingForOptions,
		maxProfileGenders,
		maxProfilePronouns,
		meetAtOptions,
		nsfwOptions,
		positionOptions,
		relationshipOptions,
		tribeOptions,
		vaccineOptions,
	} from "../../profile/options";
	import ProfileFormSection from "../../profile/ProfileFormSection.svelte";
	import { accountsIn, isWrong, rowsOf } from "./account-rows";
	import AccountFields from "./AccountFields.svelte";

	let {
		profile,
		genders,
		pronouns,
		tags,
		note,
		quote,
		ourProfileId,
	}: {
		/** As Grindr has him. */
		profile: Profile;
		genders: Gender[];
		pronouns: Pronoun[];
		tags: ProfileTagsResponse;
		/** Our favorite note about him, empty for none. */
		note: string;
		/** His message that brought us here. */
		quote: string | null;
		ourProfileId: number;
	} = $props();

	const MOST_TAGS = 30;
	const MOST_TEXT = 1000;
	/** Where the wheel stands when nobody knows his age. */
	const SOME_AGE = 30;

	const genderList = untrack(() => buildGenderOptions(genders));
	const pronounList = untrack(() => buildPronounOptions(pronouns));
	const tagList = untrack(() =>
		buildTagOptions({ tags, isOffered: isTagKeyOfferedNow }),
	);
	const { profileId } = untrack(() => profile);
	const owner = untrack(() => ({
		profileId,
		name: profile.displayName,
		photo: profile.medias[0]?.mediaHash ?? null,
	}));

	const theirs = (key: DetailKey): DetailValue => onGrindr(profile, key);
	const inKilos = (grams: number | null) =>
		grams === null ? null : Math.round(grams / 100) / 10;

	function filledIn() {
		const given = givenTo(profileId);
		const one = <T,>(key: DetailKey): T | null =>
			(given[key] ?? theirs(key)) as T | null;
		const many = <T,>(key: DetailKey): T[] => [...(one<T[]>(key) ?? [])];
		return {
			displayName: one<string>("displayName") ?? "",
			age: one<number>("age"),
			sexualPosition: one<number>("sexualPosition"),
			height: one<number>("height"),
			weightKg: inKilos(one<number>("weight")),
			bodyType: one<number>("bodyType"),
			profileTags: many<string>("profileTags"),
			aboutMe: one<string>("aboutMe") ?? "",
			genders: many<number>("genders"),
			pronouns: many<number>("pronouns"),
			grindrTribes: many<number>("grindrTribes"),
			ethnicity: one<number>("ethnicity"),
			relationshipStatus: one<number>("relationshipStatus"),
			lookingFor: many<number>("lookingFor"),
			meetAt: many<number>("meetAt"),
			nsfw: one<number>("nsfw"),
			tribesImInto: many<number>("tribesImInto"),
			hivStatus: one<number>("hivStatus"),
			lastTestedDate: one<number>("lastTestedDate"),
			sexualHealth: many<number>("sexualHealth"),
			vaccines: many<number>("vaccines"),
			accounts: rowsOf(accountsOf(profileId)),
		};
	}

	let form = $state(filledIn());
	let savedForm = $state.raw(untrack(() => $state.snapshot(form)));
	let saving = $state(false);
	let tried = $state(false);
	let picturing = $state(false);
	let tasting = $state(false);
	let element = $state<HTMLElement | null>(null);

	const dirty = $derived(!deepEqual($state.snapshot(form), savedForm));
	const tooLong = $derived(form.aboutMe.length > MOST_TEXT);
	guardUnsavedChanges(() => dirty && !saving);

	const picture = $derived(givenTo(profileId).picture ?? null);
	const name = $derived(nameFor(profileId, profile.displayName));
	const names = untrack(() =>
		possibleNames({
			note,
			onProfile: nameInProfile({
				displayName: profile.displayName,
				about: profile.aboutMe,
			}),
			written: nameFromChat({ profileId, ourProfileId }),
		}),
	);
	const offeredNames = $derived(
		names
			.filter(
				({ name: one }) =>
					one !== form.displayName.trim() &&
					one !== profile.displayName?.trim(),
			)
			.slice(0, 4),
	);
	const tastes = $derived(
		privateHistory.open && privateHistory.settings.showOnProfiles
			? (privateHistory.person(profileId)?.tastes ?? {})
			: null,
	);

	/** What stands there now, null for nothing. */
	function valueOf(key: DetailKey): DetailValue {
		if (key === "weight") {
			const his = theirs("weight") as number | null;
			// The field knows no single grams.
			if (form.weightKg === inKilos(his)) return his;
			return form.weightKg === null
				? null
				: Math.round(form.weightKg * 1000);
		}
		const value = $state.snapshot(form[key]);
		const kept = typeof value === "string" ? value.trim() : value;
		if (kept === "" || kept === null) return null;
		return Array.isArray(kept) && kept.length === 0
			? null
			: (kept as DetailValue);
	}

	/** What he says himself needs no word of ours. */
	function ours(key: DetailKey): DetailValue {
		const value = valueOf(key);
		return deepEqual(value, theirs(key)) ? null : value;
	}

	function takeBack(key: DetailKey) {
		const his = theirs(key);
		if (key === "weight") form.weightKg = inKilos(his as number | null);
		else {
			const empty = Array.isArray($state.snapshot(form[key]))
				? []
				: typeof form[key] === "string"
					? ""
					: null;
			Object.assign(form, {
				[key]: Array.isArray(his) ? [...his] : (his ?? empty),
			});
		}
	}

	const KEYS = [
		...(["displayName", "age", "sexualPosition", "height"] as const),
		...(["weight", "bodyType", "profileTags", "aboutMe"] as const),
		...(["genders", "pronouns", "grindrTribes", "ethnicity"] as const),
		...(["relationshipStatus", "lookingFor", "meetAt", "nsfw"] as const),
		...(["tribesImInto", "hivStatus", "lastTestedDate"] as const),
		...(["sexualHealth", "vaccines"] as const),
	] satisfies DetailKey[];

	async function save() {
		if (saving || tooLong || !dirty) return;
		tried = true;
		if (extra("socials") && form.accounts.some(isWrong)) {
			await tick();
			element
				?.querySelector("[data-wrong]")
				?.scrollIntoView({ block: "center" });
			return;
		}
		saving = true;
		try {
			const given = givenTo(profileId);
			const changes: DetailChanges = Object.fromEntries(
				KEYS.map((key) => [key, ours(key)] as const).filter(
					([key, value]) => !deepEqual(given[key] ?? null, value),
				),
			);
			if (Object.keys(changes).length > 0)
				await giveDetails(owner, changes);
			const accounts = accountsIn($state.snapshot(form.accounts));
			if (
				extra("socials") &&
				!deepEqual(accounts, accountsIn(savedForm.accounts))
			)
				await setAccounts(owner, accounts);
			form = filledIn();
			savedForm = $state.snapshot(form);
			tried = false;
			toast.success(t("added.details.saved"));
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.details.saveFailed"), error });
		} finally {
			saving = false;
		}
	}

	async function savePicture(
		chosen: DetailChanges["picture"],
	): Promise<boolean> {
		try {
			await giveDetails(owner, { picture: chosen });
			return true;
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.details.saveFailed"), error });
			return false;
		}
	}

	const labels = {
		genders: genderList.resolveLabel,
		pronouns: pronounList.resolveLabel,
		tags: tagList.resolveLabel,
	};
	const behind = (key: DetailKey) =>
		describeDetail({
			...{ key, value: theirs(key), labels },
			units: preferencesSnapshot().units,
		});
</script>

{#snippet mine(key: DetailKey)}
	{#if ours(key) !== null}
		{@const his = behind(key)}
		<div
			class="-mt-1.5 flex min-h-8 items-center gap-2 px-1 text-sm"
			data-slot="own-detail"
			data-detail={key}
		>
			<span class="shrink-0 font-semibold text-primary">
				{t("added.details.yours")}
			</span>
			<span class="min-w-0 flex-1 truncate text-muted-foreground">
				{his === null
					? t("added.details.notOnGrindr")
					: t("added.details.onGrindr", { value: his })}
			</span>
			<Button variant="ghost" size="sm" onclick={() => takeBack(key)}>
				{t("added.details.takeBack")}
			</Button>
		</div>
	{/if}
{/snippet}

{#if quote !== null}
	<p
		class="sticky top-[calc(--spacing(19)+var(--control-growth))] z-10 flex shrink-0 items-start gap-2 rounded-2xl bg-secondary px-4 py-2.5"
		data-slot="detail-quote"
	>
		<ChatCircleIcon class="mt-0.5 size-5 shrink-0 text-primary" />
		<span class="line-clamp-3 wrap-anywhere" translate="no">{quote}</span>
	</p>
{/if}
<form
	bind:this={element}
	data-slot="details-form"
	class="flex grow flex-col gap-6"
	onsubmit={(event) => event.preventDefault()}
>
	<p class="px-1 text-sm text-muted-foreground">
		{t("added.details.note")}
	</p>
	<fieldset disabled={saving} class="contents">
		<ProfileFormSection title={t("settings.profile.sections.photos")}>
			<button
				type="button"
				data-slot="picture-row"
				onclick={() => (picturing = true)}
				class="flex items-center gap-3.5 rounded-2xl border px-4 py-3 text-start"
			>
				<UserAvatar
					mediaHash={profile.medias[0]?.mediaHash ?? null}
					{profileId}
					class="size-16 shrink-0 overflow-hidden rounded-full"
				/>
				<span class="flex min-w-0 flex-1 flex-col gap-0.5">
					<span class="font-medium">
						{t("added.details.picture.one")}
					</span>
					<span
						class={[
							"text-sm",
							picture === null
								? "text-muted-foreground"
								: "font-semibold text-primary",
						]}
					>
						{picture === null
							? t("added.details.picture.fromGrindr")
							: t("added.details.picture.yourChoice")}
					</span>
				</span>
				<CaretRightIcon class="size-4 shrink-0 text-muted-foreground" />
			</button>
		</ProfileFormSection>

		<ProfileFormSection title={t("settings.profile.sections.basics")}>
			<TextField
				label={t("settings.profile.fields.displayName")}
				bind:value={form.displayName}
				maxLength={MAX_NAME}
				placeholder={t("added.names.field")}
			/>
			{#if offeredNames.length > 0}
				<div
					role="group"
					aria-label={t("added.names.likely")}
					class="flex flex-wrap items-center gap-2 px-1"
				>
					<span class="text-sm text-muted-foreground">
						{t("added.names.likely")}
					</span>
					{#each offeredNames as one (one.name)}
						<Button
							variant="secondary"
							class="h-9 rounded-full px-4"
							onclick={() => (form.displayName = one.name)}
						>
							<span translate="no">{one.name}</span>
						</Button>
					{/each}
				</div>
			{/if}
			{@render mine("displayName")}
			<Field label={t("settings.profile.fields.age")}>
				{#snippet picker({ labelId })}
					{#if form.age === null}
						<Button
							variant="outline"
							class="w-full justify-between font-normal text-muted-foreground"
							aria-labelledby={labelId}
							onclick={() => (form.age = SOME_AGE)}
						>
							{t("settings.profile.notSet")}
							<CaretRightIcon class="size-4 opacity-60" />
						</Button>
					{:else}
						<WheelPicker
							bind:value={form.age}
							min={ageRange.min}
							max={ageRange.max}
							unit={t("settings.profile.age.unit", {
								count: form.age,
							})}
							valueText={(age) =>
								t("settings.profile.age.a11y.value", {
									count: age,
								})}
							disabled={saving}
							aria-labelledby={labelId}
						/>
					{/if}
				{/snippet}
			</Field>
			{@render mine("age")}
			<SelectField
				label={t("settings.profile.fields.position")}
				bind:value={form.sexualPosition}
				options={positionOptions}
			/>
			{@render mine("sexualPosition")}
			<HeightField bind:value={form.height} />
			{@render mine("height")}
			<WeightField bind:value={form.weightKg} />
			{@render mine("weight")}
			<SelectField
				label={t("settings.profile.fields.bodyType")}
				bind:value={form.bodyType}
				options={bodyTypeOptions}
			/>
			{@render mine("bodyType")}
		</ProfileFormSection>

		<ProfileFormSection title={t("settings.profile.sections.about")}>
			<ComboField
				label={t("settings.profile.fields.tags")}
				bind:values={form.profileTags}
				options={tagList.options}
				resolveLabel={tagList.resolveLabel}
				max={MOST_TAGS}
				searchPlaceholder={t("common.tags.searchPlaceholder")}
			/>
			{@render mine("profileTags")}
			{#if tastes !== null}
				{#each ["likes", "dislikes"] as const as taste (taste)}
					{@const his = Object.keys(tastes).filter(
						(tag) => tastes[tag] === taste,
					)}
					<Field label={t(`added.private.taste.${taste}`)}>
						{#snippet picker({ labelId })}
							<Button
								variant="outline"
								class="w-full justify-between gap-2 font-normal"
								data-slot="tastes-{taste}"
								aria-labelledby={labelId}
								onclick={() => (tasting = true)}
							>
								<span
									class={[
										"truncate",
										{
											"text-muted-foreground":
												his.length === 0,
										},
									]}
								>
									{his.length === 0
										? t("settings.profile.notSet")
										: formatList(his)}
								</span>
								<CaretRightIcon class="size-4 opacity-60" />
							</Button>
						{/snippet}
					</Field>
				{/each}
			{/if}
			<MultilineField
				label={t("settings.profile.fields.aboutMe")}
				bind:value={form.aboutMe}
				maxLength={MOST_TEXT}
			/>
			{@render mine("aboutMe")}
		</ProfileFormSection>

		<ProfileFormSection title={t("common.profileSections.stats")}>
			<ComboField
				label={t("settings.profile.fields.gender")}
				bind:values={form.genders}
				options={genderList.options}
				resolveLabel={genderList.resolveLabel}
				exclude={genderList.exclusions}
				max={maxProfileGenders}
				searchPlaceholder={t(
					"settings.profile.placeholders.searchGenders",
				)}
			/>
			{@render mine("genders")}
			<ComboField
				label={t("settings.profile.fields.pronouns")}
				bind:values={form.pronouns}
				options={pronounList.options}
				resolveLabel={pronounList.resolveLabel}
				max={maxProfilePronouns}
				searchPlaceholder={t(
					"settings.profile.placeholders.searchPronouns",
				)}
			/>
			{@render mine("pronouns")}
			<MultiSelectField
				label={t("added.details.tribes")}
				bind:values={form.grindrTribes}
				options={tribeOptions.filter(({ value }) =>
					isTribeOfferedNow(value),
				)}
			/>
			{@render mine("grindrTribes")}
			<SelectField
				label={t("settings.profile.fields.ethnicity")}
				bind:value={form.ethnicity}
				options={ethnicityOptions}
			/>
			{@render mine("ethnicity")}
			<SelectField
				label={t("settings.profile.fields.relationshipStatus")}
				bind:value={form.relationshipStatus}
				options={relationshipOptions}
			/>
			{@render mine("relationshipStatus")}
		</ProfileFormSection>

		<ProfileFormSection title={t("common.profileSections.expectations")}>
			<MultiSelectField
				label={t("settings.profile.fields.lookingFor")}
				bind:values={form.lookingFor}
				options={lookingForOptions}
			/>
			{@render mine("lookingFor")}
			<MultiSelectField
				label={t("settings.profile.fields.meetAt")}
				bind:values={form.meetAt}
				options={meetAtOptions}
			/>
			{@render mine("meetAt")}
			<SelectField
				label={t("settings.profile.fields.acceptNsfwPics")}
				bind:value={form.nsfw}
				options={nsfwOptions}
			/>
			{@render mine("nsfw")}
			<MultiSelectField
				label={t("added.details.tribesInto")}
				bind:values={form.tribesImInto}
				options={tribeOptions}
			/>
			{@render mine("tribesImInto")}
		</ProfileFormSection>

		<ProfileFormSection title={t("common.profileSections.health")}>
			<SelectField
				label={t("settings.profile.fields.hivStatus")}
				bind:value={form.hivStatus}
				options={hivOptions}
			/>
			{@render mine("hivStatus")}
			<DateField
				label={t("settings.profile.fields.lastTested")}
				bind:value={form.lastTestedDate}
			/>
			{@render mine("lastTestedDate")}
			<MultiSelectField
				label={t("settings.profile.fields.sexualHealthPractices")}
				bind:values={form.sexualHealth}
				options={healthOptions}
			/>
			{@render mine("sexualHealth")}
			<MultiSelectField
				label={t("settings.profile.fields.vaccines")}
				bind:values={form.vaccines}
				options={vaccineOptions}
			/>
			{@render mine("vaccines")}
		</ProfileFormSection>

		{#if extra("socials")}
			<ProfileFormSection title={t("common.profileSections.socials")}>
				<AccountFields bind:rows={form.accounts} checked={tried} />
			</ProfileFormSection>
		{/if}
	</fieldset>

	{#if dirty}
		<SaveChangesBar
			type="submit"
			{saving}
			disabled={tooLong}
			onclick={() => void save()}
		/>
	{/if}
</form>

<PictureSheet
	bind:open={picturing}
	{profileId}
	{ourProfileId}
	{name}
	onGrindr={profile.medias[0]?.mediaHash ?? null}
	current={picture}
	onsave={savePicture}
/>

{#if tastes !== null}
	<TastesSheet
		bind:open={tasting}
		name={name ?? ""}
		{tastes}
		onChange={(changed) =>
			void privateHistory
				.setTastes({ profile: owner, tastes: changed })
				.catch((error: unknown) => {
					console.error(error);
					toast.error(t("added.private.errors.saveFailed"));
				})}
	/>
{/if}
