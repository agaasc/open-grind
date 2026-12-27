<script lang="ts">
	import { anyExtra, extra } from "#lib/extras/extras.svelte.ts";
	import CameraIcon from "phosphor-svelte/lib/CameraIcon";
	import EyesIcon from "phosphor-svelte/lib/EyesIcon";
	import GlobeStandIcon from "phosphor-svelte/lib/GlobeStandIcon";
	import HeartbeatIcon from "phosphor-svelte/lib/HeartbeatIcon";
	import PencilSimpleIcon from "phosphor-svelte/lib/PencilSimpleIcon";
	import ProhibitIcon from "phosphor-svelte/lib/ProhibitIcon";
	import HouseIcon from "phosphor-svelte/lib/HouseIcon";
	import SyringeIcon from "phosphor-svelte/lib/SyringeIcon";
	import UsersIcon from "phosphor-svelte/lib/UsersIcon";
	import UsersThreeIcon from "phosphor-svelte/lib/UsersThreeIcon";

	import { childSafetyReportShown } from "#lib/components/report/child-safety.ts";
	import DetailsSheet from "#lib/components/details/DetailsSheet.svelte";
	import ProfileName from "#lib/components/details/ProfileName.svelte";
	import ProfileCity from "#lib/components/cities/ProfileCity.svelte";
	import ProfileAccounts from "#lib/components/socials/ProfileAccounts.svelte";
	import ProfilePhone from "#lib/components/phones/ProfilePhone.svelte";
	import ChildSafetyReportButton from "#lib/components/report/ChildSafetyReportButton.svelte";
	import ReportSheet from "#lib/components/report/ReportSheet.svelte";
	import {
		givenTo,
		nameBehind,
		nameFor,
		withDetails,
	} from "#lib/details/details.svelte.ts";
	import { formatDate, formatList } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		acceptNSFWPics,
		ethnicities,
		healthPracticeLabels,
		hivStatusLabels,
		lookingForAfterLabel,
		meetAt as meetAtLabels,
		relationshipStatuses,
		tribes,
		tribesAfterLabel,
		vaccines as vaccineLabels,
	} from "#lib/model/users/profiles.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import AboutMe from "./AboutMe.svelte";
	import CreationEstimate from "./CreationEstimate.svelte";
	import Distance from "./Distance.svelte";
	import Genders from "./fields/GendersPronouns.svelte";
	import HivStatusIcon from "./fields/HivStatusIcon.svelte";
	import LastTested from "./fields/LastTested.svelte";
	import LookupField from "./fields/LookupField.svelte";
	import ProfileField from "./fields/ProfileField.svelte";
	import ProfileValueLabel from "./fields/ProfileValueLabel.svelte";
	import Socials from "./fields/Socials.svelte";
	import Height from "./HeightWeightBodyType.svelte";
	import NewBadge from "./NewBadge.svelte";
	import OnlineStatus from "./OnlineStatus.svelte";
	import type { ProfileState } from "./profile-state.svelte";
	import ProfileHeading from "./ProfileHeading.svelte";
	import ProfileSection from "./ProfileSection.svelte";
	import ProfileTags from "./ProfileTags.svelte";
	import OwnMedia from "./private/OwnMedia.svelte";
	import HistoryCard from "./private/HistoryCard.svelte";
	import ProfileRightNowPost from "./right-now-post/ProfileRightNowPost.svelte";
	import RightNowBadge from "./RightNowBadge.svelte";
	import SexualPosition from "./SexualPosition.svelte";

	let {
		profileState,
		gone = null,
	}: {
		profileState: ProfileState;
		/** Set when Grindr shows him no longer, with when he was last seen. */
		gone?: { by: "us" | "them" | "nobody"; at: number } | null;
	} = $props();

	/** As Grindr has him. */
	const official = $derived(profileState.profile);
	const ourProfile = $derived(profileState.isOurProfile);
	const profile = $derived(
		official === null || ourProfile ? official : withDetails(official),
	);
	const detailed = $derived(
		Object.keys(givenTo(official?.profileId)).some(
			(key) => key !== "displayName",
		),
	);
	const tastes = $derived(
		!ourProfile &&
			privateHistory.open &&
			privateHistory.settings.showOnProfiles
			? Object.entries(
					privateHistory.person(official?.profileId ?? -1)?.tastes ??
						{},
				)
			: [],
	);
	const likes = $derived(
		tastes.flatMap(([tag, taste]) => (taste === "likes" ? [tag] : [])),
	);
	const dislikes = $derived(
		tastes.flatMap(([tag, taste]) => (taste === "dislikes" ? [tag] : [])),
	);
	let detailing = $state(false);

	let childSafetyReportOpen = $state(false);
	let usingName = $state(false);
</script>

{#if profile && official}
	{@const {
		displayName: onGrindr,
		age,
		onlineUntil,
		seen,
		isVisiting,
		distance,
		rightNow,
		isNew,
		sexualPosition,
		height,
		weight,
		bodyType,
		profileTags,
		aboutMe,
		genders,
		pronouns,
		ethnicity,
		relationshipStatus,
		grindrTribes,
		tribesImInto,
		lookingFor,
		meetAt,
		nsfw,
		hivStatus,
		lastTestedDate: lastTestedDateValue,
		vaccines,
		sexualHealth: sexualHealthValue,
		socialNetworks,
	} = profile}
	{@const displayName = ourProfile
		? onGrindr
		: nameFor(profile.profileId, onGrindr)}
	{@const behind = ourProfile
		? null
		: nameBehind(profile.profileId, onGrindr)}
	<div
		class={[
			"flex flex-col p-4",
			{ "pb-24": ourProfile, "pb-40": !ourProfile },
		]}
	>
		<ProfileHeading
			{displayName}
			{age}
			onedit={displayName === onGrindr
				? undefined
				: () => (usingName = true)}
		/>
		{#if behind !== null}
			<p
				class="text-sm wrap-anywhere text-muted-foreground"
				data-slot="name-on-grindr"
				translate="no"
			>
				{t("added.names.onGrindr", { name: behind })}
			</p>
		{/if}
		<div
			data-slot="profile-status-row"
			class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
		>
			<OnlineStatus
				onlineUntil={onlineUntil ?? null}
				{seen}
				self={ourProfile}
				{isVisiting}
			/>
			<Distance {distance} />
			<RightNowBadge status={rightNow} />
			<NewBadge {isNew} />
			{#if gone !== null}
				<span class="text-muted-foreground" data-slot="gone-since">
					{t(`added.keptChat.gone.${gone.by}`, {
						date: formatDate({
							date: gone.at,
							preset: "monthDayYear",
						}),
					})}
				</span>
			{/if}
		</div>
		{#if sexualPosition !== null || height !== null || weight !== null || bodyType !== null}
			<div
				class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm"
			>
				{#if sexualPosition !== null && sexualPosition !== undefined}
					<SexualPosition {sexualPosition} />
				{/if}
				<Height {height} {weight} {bodyType} />
			</div>
		{/if}
		{#if !ourProfile && anyExtra("details", "city", "phones", "socials")}
			<div class="mt-3 flex flex-wrap items-center gap-2">
				{#if extra("details")}
					<ProfileName
						profile={official}
						ourProfileId={profileState.ourProfileId}
						note={profileState.note?.notes ?? null}
						bind:using={usingName}
					/>
				{/if}
				{#if extra("city")}
					<ProfileCity {profile} />
				{/if}
				{#if extra("phones")}
					<ProfilePhone
						{profile}
						ourProfileId={profileState.ourProfileId}
					/>
				{/if}
				{#if extra("socials")}
					<ProfileAccounts
						{profile}
						ourProfileId={profileState.ourProfileId}
					/>
				{/if}
				{#if extra("details")}
					<button
						type="button"
						data-slot="edit-details"
						onclick={() => (detailing = true)}
						class="flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-dashed border-primary ps-3.5 pe-4.5 font-medium text-primary"
					>
						<PencilSimpleIcon
							weight="bold"
							class="size-5 shrink-0"
						/>
						{detailed || tastes.length > 0
							? t("added.details.edit")
							: t("added.details.add")}
					</button>
					<DetailsSheet
						bind:open={detailing}
						profile={official}
						ourProfileId={profileState.ourProfileId}
						note={profileState.note?.notes ?? null}
					/>
				{/if}
			</div>
		{/if}
		{#if !ourProfile && childSafetyReportShown()}
			<ChildSafetyReportButton
				class="mt-4"
				onclick={() => (childSafetyReportOpen = true)}
			/>
			<ReportSheet
				bind:open={childSafetyReportOpen}
				target={{ kind: "profile", profileId: profile.profileId }}
				initialReason="UNDERAGE"
			/>
		{/if}
		{#if !ourProfile && privateHistory.open && privateHistory.settings.showOnProfiles}
			<HistoryCard {profile} />
		{/if}
		{#if profileState.rightNowPost !== null}
			<ProfileRightNowPost
				post={profileState.rightNowPost}
				own={ourProfile}
				{displayName}
				onlineUntil={onlineUntil ?? null}
				distance={distance ?? undefined}
			/>
		{/if}
		<ProfileTags
			tags={profileTags}
			more={likes}
			starred={privateHistory.open ? privateHistory.settings.myKinks : []}
		/>
		{#if !ourProfile && privateHistory.open && privateHistory.settings.showOnProfiles}
			<OwnMedia profileId={profile.profileId} />
		{/if}
		{#if aboutMe !== null}
			<AboutMe>{aboutMe}</AboutMe>
		{/if}
		<ProfileSection title={t("common.profileSections.stats")}>
			<Genders {genders} {pronouns} />
			<LookupField
				icon={UsersThreeIcon}
				value={grindrTribes}
				options={tribes}
			/>
			<LookupField
				icon={GlobeStandIcon}
				value={ethnicity}
				options={ethnicities}
			/>
			<LookupField
				icon={UsersIcon}
				value={relationshipStatus}
				options={relationshipStatuses}
			/>
		</ProfileSection>
		<ProfileSection title={t("common.profileSections.expectations")}>
			<LookupField
				icon={UsersThreeIcon}
				label={t("profile.fields.imInto")}
				value={tribesImInto}
				options={tribesAfterLabel}
			/>
			<LookupField
				icon={EyesIcon}
				weight="fill"
				label={t("profile.fields.lookingFor")}
				value={lookingFor}
				options={lookingForAfterLabel}
			/>
			<LookupField
				icon={HouseIcon}
				label={t("profile.fields.meetAt")}
				value={meetAt}
				options={meetAtLabels}
			/>
			<LookupField
				icon={CameraIcon}
				label={t("profile.fields.acceptNsfwPics")}
				value={nsfw}
				options={acceptNSFWPics}
			/>
			{#if dislikes.length > 0}
				<ProfileField>
					<ProhibitIcon class="shrink-0" />
					<ProfileValueLabel
						label={t("added.private.taste.dislikes")}
					>
						<span translate="no">{formatList(dislikes)}</span>
					</ProfileValueLabel>
				</ProfileField>
			{/if}
		</ProfileSection>
		<ProfileSection title={t("common.profileSections.health")}>
			<LookupField
				icon={HivStatusIcon}
				label={t("profile.fields.hivStatus")}
				value={hivStatus}
				options={hivStatusLabels}
			/>
			<LastTested lastTestedDate={lastTestedDateValue} />
			<LookupField
				icon={SyringeIcon}
				label={t("profile.fields.vaccinatedFor")}
				value={vaccines}
				options={vaccineLabels}
			/>
			<LookupField
				icon={HeartbeatIcon}
				label={t("common.profileFields.healthPractices")}
				value={sexualHealthValue}
				options={healthPracticeLabels}
			/>
		</ProfileSection>
		<ProfileSection title={t("common.profileSections.socials")}>
			<Socials socials={socialNetworks} />
		</ProfileSection>
		<CreationEstimate profileId={profileState.profileId} />
	</div>
{/if}
