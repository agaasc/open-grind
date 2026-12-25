<script>
	import PageTitle from "#lib/components/shared/PageTitle.svelte";
	import { t } from "#lib/i18n/index.ts";
	import AccountsOnDevice from "./AccountsOnDevice.svelte";
	import SignInForm from "./SignInForm.svelte";
</script>

<PageTitle page={t("auth.signIn.title")} />
<div class="m-auto flex w-full flex-col gap-6">
	<AccountsOnDevice />
	<SignInForm />
</div>
