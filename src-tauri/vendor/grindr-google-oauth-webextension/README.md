# Grindr Google OAuth WebExtension

> [!NOTE]
> If you're an Android user, you might be looking for [Open Grind](https://opengrind.org) or [Open Grind Google OAuth Android app](https://git.opengrind.org/open-grind/google-oauth-app) instead.

WebExtension that gets a Google OAuth access token for Grindr sign-in. It opens Google's own sign-in page with the settings Grindr Web used and catches the token where Google hands it to the page that opened it. It doesn't load Grindr Web, which closes on January 20, 2027. An extension is needed because Google refuses to sign in inside embedded app WebViews, and GeckoView doesn't let the host app inject JS into pages.

The extension runs on `accounts.google.com` only in tabs it opened itself and leaves every other Google sign-in alone.

![Screenshot](./contrib/screenshot.avif)

## Install

- **Firefox, Librewolf** (desktop & Android):
    - [Download from addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/grindr-google-oauth/) (recommended)
    - _or_ download `grindr_google_oauth-x.x.x-firefox.zip` from [Releases](https://git.opengrind.org/open-grind/grindr-google-oauth-webextension/releases), unarchive, load the unpacked directory via `about:debugging` (This Firefox → "Load Temporary Add-on")
- **Google Chrome, Chromium & Chromium-based browsers** (desktop only):
    - [Download from chrome.google.com](https://chromewebstore.google.com/detail/grindr-google-oauth/oknhfchbiaghpdadehfnlkelhlflpgck) (recommended)
    - _or_ download `grindr_google_oauth-x.x.x-chrome.zip` from [Releases](https://git.opengrind.org/open-grind/grindr-google-oauth-webextension/releases), unarchive, load the unpacked directory via `chrome://extensions` (Developer mode → "Load unpacked")
- **GeckoView** (for developers embedding this project into their Android app):
    - Download `grindr_google_oauth-x.x.x-geckoview.zip` from [Releases](https://git.opengrind.org/open-grind/grindr-google-oauth-webextension/releases), bundle the built `web-ext-artifacts/geckoview/` directory in your app's `assets/` and install it as a built-in extension via `runtime.webExtensionController.ensureBuiltIn(uri, id)` (`nativeMessaging` and `geckoViewAddons` are privileged permissions that only work for a built-in extension)

Alternatively, clone the repository yourself and build the extension using `./build.sh [firefox|chrome|geckoview]` (requires [Bun](https://bun.com)).

## Usage

**Firefox, Librewolf** (desktop & Android) and **Google Chrome, Chromium & Chromium-based browsers** (desktop only):

1. Install the extension
2. Click the toolbar icon
3. Sign in on the Google page that opens in a new tab
4. Tap "Copy token" on the page that follows and paste it into the host app

**GeckoView**:

1. Install the extension as a built-in (see above) and load `shared/start.html` from its base URL (`extension.metaData.baseUrl`) in a `GeckoSession`. If the session is private, allow the extension in private browsing.
2. The start page opens Google's sign-in. After the user signs in, the token is sent to your app over native messaging.
3. Register the delegate on the extension:

```kotlin
runtime.webExtensionController
    .ensureBuiltIn(
        "resource://android/assets/grindr-google-oauth/",
        "grindr-google-oauth-webextension@opengrind.org",
    )
    .accept { extension ->
        extension?.setMessageDelegate(delegate, "grindr_google_oauth")
        runtime.webExtensionController.setAllowedInPrivateBrowsing(extension!!, true)
    }
```

The delegate receives:

| Message                                   | Meaning                                                     |
| ----------------------------------------- | ----------------------------------------------------------- |
| `{ "type": "token", "token": "ya29..." }` | the access token                                            |
| `{ "type": "error", "error": "..." }`     | sign-in failed; the reason is already on screen in the page |

Answer every message from `onMessage`:

- `GeckoResult.fromValue(true)` once you have taken the token, or for an error you have noted
- `GeckoResult.fromException(...)` to refuse it, which puts the page back on "Try again"
- Any other reply, including `false` or `null`, also counts as taken. The page then stays on "Signing in with Google...", so move the session on (the reference app loads `shared/token.html#<token>`)
- Reply with a primitive. A `JSONObject` reply fails with "Invalid event data for callback" and the page hangs until it times out.
- Reply within 10 seconds. After that the page shows "The app didn't answer." and re-enables the button.

One delegate is kept per runtime, per extension id and native app name, and the last registration wins. If more than one activity shares the runtime, register again in `onResume()`, or a finished activity keeps the delegate and tokens go nowhere. GeckoView also queues messages sent while no delegate is registered, so register before loading the page.

A session-level delegate (`session.webExtensionController.setMessageDelegate(extension, delegate, name)`) receives messages from extension pages in that session. This extension sends none, so you do not need one.

The token is then to be used with the [`/v8/sessions/thirdparty` endpoint](https://opengrind.org/grindr-api/authentication#login-via-third-party-wip).

## License

[MIT](./LICENSE)
