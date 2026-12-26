import AtIcon from "phosphor-svelte/lib/AtIcon";
import FacebookLogoIcon from "phosphor-svelte/lib/FacebookLogoIcon";
import InstagramLogoIcon from "phosphor-svelte/lib/InstagramLogoIcon";
import PhoneIcon from "phosphor-svelte/lib/PhoneIcon";
import SnapchatLogoIcon from "phosphor-svelte/lib/SnapchatLogoIcon";
import TelegramLogoIcon from "phosphor-svelte/lib/TelegramLogoIcon";
import TiktokLogoIcon from "phosphor-svelte/lib/TiktokLogoIcon";
import WhatsappLogoIcon from "phosphor-svelte/lib/WhatsappLogoIcon";
import XLogoIcon from "phosphor-svelte/lib/XLogoIcon";

import type { Network } from "#lib/socials/model.ts";

export const NETWORK_ICONS = {
	instagram: InstagramLogoIcon,
	telegram: TelegramLogoIcon,
	snapchat: SnapchatLogoIcon,
	x: XLogoIcon,
	tiktok: TiktokLogoIcon,
	facebook: FacebookLogoIcon,
	whatsapp: WhatsappLogoIcon,
	viber: PhoneIcon,
	other: AtIcon,
} satisfies Record<Network, unknown>;
