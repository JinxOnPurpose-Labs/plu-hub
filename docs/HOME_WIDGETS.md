# Android home widgets and Scan to find

Add **PLU Hub · pinned codes** or **PLU Hub · needed on floor** through your launcher's normal Widgets picker. They are home-screen widgets, not lock-screen widgets. Resize horizontally/vertically; text uses Android font scaling. Both are read-only previews: tapping opens the app, not a checkbox or an automatic edit.

## Pinned codes

Use the reader's existing favourite stars. Each visible row shows the public item name and exact stored code, including leading zeroes. Tapping opens that item. No new selection/account setting is needed. Missing/removed items are marked unavailable, never substituted. The public catalogue/favourite cache is separate from account data. Saved/offline and last-checked labels distinguish cached values from a fresh request. Larger widgets show more rows, with a visible count when the preview is shortened.

## Needed on floor

Sign in normally inside the app. Only unchecked, nonblank rows of the **saved account list** appear; guest drafts and unsaved account edits are never persisted for the widget. The preview contains at most the first12 needed rows with a total count. Tap to open the actual list; existing guest/adoption choices and unsaved work are preserved. Finish or close an open dialog before a pending widget destination opens. There are no fake checkboxes or extra list-editing features.

The native worker reads the existing fixed HTTPS `/api/app/me` and `/api/app/floor-list` routes, verifies account/expiry and refuses redirects. It uses the existing Keystore-encrypted opaque session, not a password or new API key. A separate AES-GCM key encrypts the bounded private preview in app-private preferences. Its account ID, token fingerprint, expiry and revision are inside the ciphertext. Both session and private preview are excluded from cloud backup/device transfer. Private rows do not go into browser storage, public catalogue/favourites, logs, audit/SSE, intent extras or a collection service.

Logout/token replacement erases the private key/cache and re-renders. Expired or mismatched previews are refused on every read; a platform inexact expiry alarm requests re-rendering. A verified401/403 clears the remembered session and preview. In-flight responses are fenced by actual token/session generation and native refresh epoch; older list revisions cannot overwrite newer snapshots. No stale previous-account callback may repopulate the cache.

**Freshness is not continuous monitoring.** App save/sign-in/foreground, manual Refresh and system widget updates request OS-scheduled bounded reads. Android may delay jobs/alarms, especially while idle/offline. The label says when a preview was checked and that it may be out of date; offline revocation cannot be learned until contact with the server. A launcher's previously rendered frame, screenshots, accessibility output and OS retention are outside app control, including while a delayed expiry re-render is pending. Do not use the widget for text that should not be visible on the home screen. There is no new foreground daemon or exact-alarm permission.

## Scan to find

Android's reader has **Scan to find**, using the existing offline camera decoder. A successful scan checks the current catalogue online and matches the exact stored string only. Known codes open reader detail. An online miss offers **Add item**; it does not infer a name/PLU or save anything. Normal login/editor authorization, duplicate checking, code+format review and explicit Save still apply. Only the scanned code/format are prefilled. An already-open item form is not overwritten without a discard choice.

An offline/incomplete catalogue is not proof a code is new. Cached exact matches can open with a saved-data warning; misses ask you to reconnect and scan again, without offering Add. Cancel/denial/manual entry, editor Scan to add, dirty forms and Android Back remain available. Late scan/network/login/navigation results are cancelled when you go Back or change views. The website remains manual/keyboard-scanner only, with desktop-only administration.

## Acceptance and release boundaries

Automated JS tests, synthetic browser/native-bridge flows, pure JVM policies/crypto and Android build/resource checks are software evidence, not physical launcher/Keystore/POS verification. On a real phone, check both widgets, multiple instances, resizing/font scaling, item removal/favourites, widget taps while a dirty dialog is open, process death/phone restart, account switch/logout/offline/expiry/revocation, system refresh and camera permission/Back/login return. Use synthetic list text for diagnostic screenshots. Do not publish private notes or credentials.

Issue15 remains open for physical widget/scan acceptance; issue13 retains its separate remembered-login acceptance. Issue11's Play Protect block is unresolved: signature/hash checks are not malware clearance. Keep protection enabled and do not bypass a block. Before reload/update, finish guest drafts and confirm account edits say Saved. Guest RAM drafts disappear on reload/restart; acknowledged account lists persist. Publishing follows [RELEASING.md](RELEASING.md), preserving immutable original APK bytes and the existing signer/updater host. No backend/schema changes are needed for these features.
