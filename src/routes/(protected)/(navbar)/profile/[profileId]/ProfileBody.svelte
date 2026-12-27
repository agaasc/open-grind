<script lang="ts">
	import CameraIcon from "phosphor-svelte/lib/CameraIcon";
	import EyesIcon from "phosphor-svelte/lib/EyesIcon";
	import GlobeStandIcon from "phosphor-svelte/lib/GlobeStandIcon";
	import HeartbeatIcon from "phosphor-svelte/lib/HeartbeatIcon";
	import HouseIcon from "phosphor-svelte/lib/HouseIcon";
	import SyringeIcon from "phosphor-svelte/lib/SyringeIcon";
	import UsersIcon from "phosphor-svelte/lib/UsersIcon";
	import UsersThreeIcon from "phosphor-svelte/lib/UsersThreeIcon";

	import { childSafetyReportShown } from "#lib/components/report/child-safety.ts";
	import ProfileName from "#lib/components/details/ProfileName.svelte";
	import ProfileCity from "#lib/components/cities/ProfileCity.svelte";
	import ProfileAccounts from "#lib/components/socials/ProfileAccounts.svelte";
	import ProfilePhone from "#lib/components/phones/ProfilePhone.svelte";
	import ChildSafetyReportButton from "#lib/components/report/ChildSafetyReportButton.svelte";
	import ReportSheet from "#lib/components/report/ReportSheet.svelte";
	import { nameBehind, nameFor } from "#lib/details/details.svelte.ts";
	import { formatDate } from "#lib/i18n/format.ts";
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
	import Socials from "./fields/Socials.svelte";
	import Height from "./HeightWeightBodyType.svelte";
	import NewBadge from "./NewBadge.svelte";
	import OnlineStatus from "./OnlineStatus.svelte";
	import type { ProfileState } from "./profile-state.svelte";
	import ProfileHeading from "./ProfileHeading.svelte";
	import ProfileSection from "./ProfileSection.svelte";
	import ProfileTags from "./ProfileTags.svelte";
	import OwnMedia from "./private/OwnMedia.svelte";
	import ProfileTastes from "./private/ProfileTastes.svelte";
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

	const profile = $derived(profileState.profile);
	const ourProfile = $derived(profileState.isOurProfile);

	let childSafetyReportOpen = $state(false);
	let usingName = $state(false);
</script>

{#if profile}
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
		{#if !ourProfile}
			<div class="mt-3 flex flex-wrap items-center gap-2">
				<ProfileName
					{profile}
					ourProfileId={profileState.ourProfileId}
					note={profileState.note?.notes ?? null}
					bind:using={usingName}
				/>
				<ProfileCity {profile} />
				<ProfilePhone
					{profile}
					ourProfileId={profileState.ourProfileId}
				/>
				<ProfileAccounts
					{profile}
					ourProfileId={profileState.ourProfileId}
				/>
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
		<ProfileTags tags={profileTags} />
		{#if !ourProfile && privateHistory.open && privateHistory.settings.showOnProfiles}
			<ProfileTastes {profile} />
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
