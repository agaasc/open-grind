<script lang="ts">
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { healthLock } from "#lib/health/health.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";

	const unlock = () =>
		void healthLock.unlock().catch((error: unknown) => {
			console.error(error);
			toast.error(describePrivateError(error));
		});
</script>

<section
	data-slot="health-locked"
	class="m-auto flex w-full max-w-80 flex-col items-center gap-5 py-10 text-center"
>
	<LockKeyIcon class="size-14 text-muted-foreground" />
	<h2 class="text-xl font-semibold">{t("added.health.locked.title")}</h2>
	<Button
		size="lg"
		class="w-full"
		aria-busy={healthLock.asking}
		onclick={unlock}
	>
		{t("added.meets.locked.unlock")}
	</Button>
</section>
