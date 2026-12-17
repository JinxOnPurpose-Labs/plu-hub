# PLU Hub

A small produce reference website and Android companion sharing one Express API and SQLite catalog. This is an unofficial reference, not affiliated with Walmart. Codes and barcode acceptance can vary by store, variety and size.

## What is included

- Search-first responsive reader, accent/alias-aware search, categories, device-local favorites and large barcode view. The reader keyboard Search/Enter completes the current search, moves focus out of the input and brings results into view without clearing the query or filters. IME composition and floor-list Enter are unchanged; physical Android keyboard behavior still needs device confirmation.
- Native Android package containing the same offline-capable reader assets. The latest public catalog is cached locally and refreshed when connected.
- Desktop website administration using the existing configured username/password. Mobile browsers are blocked from web-admin pages and cookie-authenticated web writes.
- A separate Android editor authenticating with the same existing credentials through app-specific API endpoints. No device enrollment, certificates or extra admin authentication ceremony.
- Add, real edit, revision conflict handling, deletion, an activity log and restoration of deleted entries.
- Website change notifications via SSE, with foreground polling/focus refresh as fallback.

**The mobile-browser gate is deliberately best-effort.** User-Agent checks can be spoofed. Password/session or app-token authorization remains mandatory on all writes; an app install or a forged app header grants no privilege.

## GitHub releases

Download published APKs and checksums from [Releases](https://github.com/JinxOnPurpose-Labs/plu-hub/releases). They mirror the existing first-party APK bytes, with source/build/signer provenance and a changelog; Android still uses its original updater host and normal installation approval. See [releasing procedure](docs/RELEASING.md) and [changelog](CHANGELOG.md). Never replace an existing version with a rebuild.

## Home widgets and reader scanning (2.6)

Android provides two resizable home widgets: existing pinned codes (name/exact code, tap to item) and unchecked saved account-list rows (read-only, tap to list). Private previews use separate Keystore AES-GCM encryption with account/token/expiry fencing and backup exclusion; guests remain RAM-only. Refresh is OS-scheduled, not real-time monitoring, and the launcher necessarily displays the text. See [widget privacy, freshness and acceptance](docs/HOME_WIDGETS.md).

Reader **Scan to find** matches exact stored code strings. Known codes open detail; a verified online miss offers explicit Add item through normal login/editor/review/Save. Offline cache misses never imply a new code. No product guessing, automatic writes or mobile-browser admin relaxation. Software checks and physical-phone acceptance are distinct; Play Protect issue11 remains unresolved.

## My Badge (2.6.6)

**My Badge** is a signed-in-only bottom-navigation button on the native app and desktop reader. It opens the account’s privately configured **original PNG image**, not a PLU/product entry. There are no product, location, code-format or registration fields. The image is shown un-tinted on white with its original aspect ratio and quiet zones; nothing is OCR-decoded, transcribed or regenerated as a produce code.

The badge is separately owned server-side data, never a bundled APK asset or public upload. Every metadata/image read requires the existing configured owner’s valid cookie/native session. Image bytes travel in an authenticated response (native bearer in the header, never a URL) and become a RAM-only blob/object URL. No localStorage, IndexedDB, offline/widget preview or other badge disk cache is added. Close/Back/logout/observed expiry/account changes synchronously clear the view and revoke the URL; generations fence late binary responses. Backgrounding clears the view. This does not promise OS screenshot/recents prevention or physical memory erasure.

Private input is configured as a separate guarded administrative data operation, never committed to source, tests, GitHub or build artifacts. Existing hidden-item storage and protected APIs from2.6.5 remain compatible and private, but this navigation no longer exposes the generic product form and does not convert or delete old records. Public catalogue/search/scans/exports/events/counts/history/media and floor-list/session behavior are unchanged.

Only synthetic, unrelated raster fixtures are used in tests. Real phone/badge-scanner acceptance and Play Protect clearance remain separate; a rendered image or signed build is not proof of scanner success. Before updating, finish guest drafts and confirm account edits say Saved. Stop if protection blocks installation; do not bypass it.

## Private sales-floor list and remembered Android login (2.5)

Floor list is a free-text checklist, separate from the shared catalogue. Each line can be edited, checked or deleted. The2.4.1 Hide checked toggle temporarily hides completed rows without deleting them, keeping their text/check state and full counts. Turn it off to review/uncheck them. The toggle itself is session-only and defaults off in a new session. Enter / mobile next-line creates the next row at the caret; multiline paste creates separate rows. IME composition is not treated as Enter. Add item also opens a blank line. Android Back closes the list without erasing it, and normal navigation/refresh of catalogue data does not overwrite it.

**Signed out:** the guest draft stays only in this open page/app's RAM. No API upload, database or browser disk cache is used for it. Reload/restart or OS process reclaim clears it; closing the panel does not. Existing guest work is never silently uploaded on sign-in: choose to upload it privately, use the saved account list (keeping the guest draft in RAM), or keep working as a guest.

**Signed in:** one private account-owned floor list is stored separately in SQLite, never in the public catalogue, audit/SSE history, telemetry or browser storage. Account ownership comes from verified identity, not a request field. App and authenticated desktop cookie APIs map the same existing configured account; there is no registration or new user-management feature. Saved lists survive token expiry and re-login. Sign-out removes account content from the displayed list, returning only the independent guest draft. A different account cannot inherit an old account view.

Save status distinguishes pending/saving/acknowledged, offline failure and revision conflict. Edits remain in account-scoped RAM on recoverable network faults. Two devices use compare-and-swap revisions: a409 does not overwrite either list. Retry save is explicit after a failure; Reload saved asks before discarding dirty work. Do not close/reload while changes are still pending or failed: the editor has **no private-list draft disk cache**. The separately scoped Android home widget may keep only an encrypted, expiry/account-bound preview of saved rows, not pending edits. List limits remain200 rows/1000 UTF-16 characters per row, with a bounded JSON payload; oversized edits/pastes are refused, not clipped. Text is literal. Hide checked is still a session-only view toggle, not list deletion.

**Android sign-in:** an opaque random bearer session expires30days after the last successful server-validated online foreground use and can be revoked. Initial restored app opening, actual Activity resume and visible online recovery can renew the SAME bearer, coalescing overlaps. Offline opens, background widgets, polling and GET/me do not renew; expired/revoked sessions cannot be revived. The app remembers it only as AES-256-GCM ciphertext under an Android Keystore key in app-private preferences, excluded from cloud backup and device transfer by both Android backup rule formats. No password or plaintext bearer goes to localStorage or SharedPreferences. Capacitor bridge logging is explicitly disabled, including debug builds, so private payloads are not intentionally logged by the bridge. Storage failure has no plaintext fallback. A process-wide native generation and JS async guards prevent a cancelled/older login from resurrecting credentials after sign-out. Forget app sign-in is available directly from the floor-list panel, including while offline; local secret removal happens before best-effort remote revocation. It does not delete the account's saved list.

Older unbound app sessions require one re-login. Only the explicit authenticated foreground renewal POST updates last activity. The additive renewed_at column preserves original created_at; each new window is exactly30days on the server. Offline validation errors are not treated as revoked credentials; a true401/expiry clears the account view. The desktop website keeps its existing3-day cookie/MemoryStore behavior and desktop/same-origin/CSRF guards: it is **not** promised persistent30-day web login. Physical Android Keystore/app-kill/reopen, hardware IME and backup/transfer acceptance still require device verification; JS bridge simulation and compilation are not those tests. Play Protect issue11 remains unresolved and this feature is not a classification fix. Keep protection enabled; do not bypass a block.

## Android Back (2.3.2)

System Back (button/gesture via AndroidX dispatcher) closes the active HTML dialog using its cancel/close lifecycle first, honoring guards during saves/photo uploads/bulk confirmation and releasing barcode screen-awake. Next it cancels pending editor navigation, hides Updates without reopening it on an outstanding check/download result, returns through the previous native tabs, then clears reader search/category/tag filters. At the unfiltered home root, it returns to Android by backgrounding the task, not killing the app or signing out. Real WebView history is used before that fallback if a separate document was opened. Camera/installer/settings/system keyboard retain their normal Android activity/IME Back handling. Physical gesture/keyboard behavior still needs device testing.

## Barcode scanning and longer codes (2.3)

The name stays **PLU Hub**. Android's Add item form has Scan barcode, plus a Scan to add shortcut. Camera permission is requested only on that action. The bundled ZXing decoder works on-device without downloading a model, saving barcode images, uploading frames or using an account/API key. Cancel/denial/no camera retains manual entry. The scan fills only the code and its format; name/category/tags require review and explicit Save. Exact duplicates are refused by the shared API. Desktop administration accepts manual/pasted/keyboard-scanner input; native camera scanning is Android-only.

Formats: existing4/5-digit PLU, UPC-A12, UPC-E8, EAN-13 (13 digits), EAN-8 (8 digits), GTIN-14, even-length ITF and plain printable Code128/uppercase Code39 (up to80 characters). Choose an explicit type for ambiguous eight-digit codes; Auto selects PLUs for4/5 digits and common retail lengths, otherwise Code128. UPC/EAN/GTIN checksums are validated, never repaired. Unknown/QR/2D/GS1-FNC1 structured payloads are not accepted by the camera scanner. No product identity lookup or PLU inference from a zero-prefixed retail scan.

The existing API/storage property `plu` remains for backwards compatibility, always text. New `code_type` controls validation/rendering and is included in CSV/JSON bulk previews, audit/undo and public reads. Existing records gain `code_type=plu` via an additive migration without recategorizing/changing values. Legacy metadata edits retain a stored type. Longer numeric codes must be JSON strings, not numbers, to protect leading zeros. Mixed-case internal values are preserved and searched literally without fuzzy code matching.

Retail/internal barcodes render the full validated value in their own symbology, never as a padded UPC. Existing PLU reference graphics keep their previous encoding; that legacy representation is not a claim of checkout compatibility. Dense long barcodes may need a larger display. Physical camera/permission/orientation and POS-scanner compatibility still require device testing. Scanner library attribution/Apache2 licenses are bundled at `public/licenses/zxing.txt`.

## Android app updates (2.2)

One manual installation of the signed2.2.0 APK is needed to add the updater to older versions. After that the app checks the first-party HTTPS release feed on launch, when returning to the foreground/online (four-hour successful-check cooldown), and periodically while visible. Updates has a manual Check now button.

Automatic downloading defaults to unmetered connections and can be disabled. Manual Download permits your chosen connection. Background/closed-app monitoring is not promised. The app never silently installs or grants itself installation privileges: Android's normal installer asks for approval. Android8+ may first require allowing PLU Hub as an installation source in system settings. An installer opening is not reported as a completed installation; canceling leaves the current app working.

The native updater accepts only fixed-origin immutable APK URLs. Downloads reject redirects, oversize/timeout responses and mismatched size/SHA256, package ID, exact release code/name, installed signer or non-forward versions. The Android package installer independently validates the APK/signature. Files stay in a restricted update-cache directory exposed read-only through an unexported scoped FileProvider. No root, device-owner setup, external-storage write or new account/key is required.

Release publishing: CI builds/tests the signed APK then generates `latest.json` beside it with `node scripts/release-manifest.js SIGNED.apk OUTPUT.json`. Before publishing, independently verify APK signature/certificate and that metadata matches bytes/version. Upload the immutable APK to its `/downloads/plu-hub-VERSION.apk` URL, verify the hosted hash, THEN atomically replace `public/updates/latest.json`. Never advertise an APK that is unavailable/unverified, reuse a versioned URL for different bytes, or embed signing/admin secrets. Version codes must increase. The app bypasses stale feed caches with a unique check query; webpage asset URLs are versioned separately. Runtime published metadata is excluded from Git. Future catalogue changes do not require an app update; they still use the shared API.

## Lookup and editing tools (2.1)

Categories: Vegetables, Fruit, Herbs and Pantry. Existing `dry` entries remain Pantry; existing categories, IDs and codes are not automatically reclassified. Optional tags: Organic/Normal (conventional), Cooler/Ambient, Table/Wet wall/Bunker/Counter (multiple display locations), By weight/Each. Unset means unknown, never inferred.

Recent lookups (12), pinned favorites and checkout display preferences are device-local. Search supports item aliases, synonyms and bounded spelling tolerance for words, never fuzzy numeric PLUs. Similar-item suggestions are warnings to compare exact labels, not recommendations to substitute a code.

Bulk tools accept JSON or CSV, up to100 rows/200KB of input. CSV needs `name,plu,cat`; optional `id,revision,organic,storage,locations,sale_unit,aliases`. Lists use `|`. Existing PLUs update; new PLUs add. All changes must be previewed then explicitly confirmed. Previews expire after ten minutes, belong to the login session, are single-use and reject a changed catalogue. The whole confirmation transaction rolls back on failure. No external PLU list is imported automatically.

Recent activity offers safe undo for create/update/photo and deleted-item restore. Undo is refused if the item changed afterward; it never rolls item revisions backward. Activity shows the latest40 events, including individual bulk changes.

Photos: edit an existing item, choose an appropriate image you have permission to publish, then Upload. The client resizes/re-encodes it (stripping metadata); authenticated server endpoints accept bounded JPEG/PNG data (512KB, up to1600px per side), stored outside source under `data/photos`,100MB total. Photos are public catalogue assets. There is no arbitrary-URL fetching, SVG upload or camera permission. Removing/undoing a photo retains its immutable file for historical recovery; no automatic photo deletion. Cached descriptions work offline; photos may require a connection.

Checkout display enlarges digits. The code dialog has a barcode-size slider and an explicit screen-awake toggle. Android uses a small foreground window-flag plugin, with no background CPU wake lock/extra permission. Browsers use Screen Wake Lock where supported; unsupported requests report that clearly. Closing the code or hiding the page releases the request. Real Android screen behavior and checkout scanner compatibility still need device testing.

The migration transaction expands the category CHECK and adds metadata, preserving existing IDs, Spanish names, dates, audit/session tables and the AUTOINCREMENT high-water mark. Unknown custom columns or external item foreign keys stop migration for review instead of silently discarding them. Old API clients omitting tag fields do not erase them.

## Architecture

Website + Android app -> HTTPS Express API -> one server-side `data/plu.db` database.

Android stores a public catalogue/favourites cache, plus Keystore-encrypted opaque sign-in and an account/expiry-bound encrypted widget preview. Guest drafts and unsaved account edits remain RAM-only. The JS bearer is held only in RAM, restored from the native encrypted store when valid, never localStorage. The password is never embedded in the app, and is cleared from its input after sign-in. Server app-session records store token hashes and expiry, not raw bearer tokens.

The existing credential values stay in `.env`. Never commit that file or database/signing material. A database schema migration adds revision/timestamp, audit, catalog-version and app-session tables without reseeding or replacing existing entries.

## Development

Node22 or newer:

```sh
npm ci
npm run build
npm test
npm start
```

Set `AUTH_USER`, `AUTH_PASSWORD`, `SESSION_SECRET`, `PORT` and `NODE_ENV` in your local protected environment. Tests use isolated fixtures and never require production credentials. For a disposable test database, set `PLU_DB_PATH` to a separate path. Never point tests at the production database.

`npm run seed` is for an intentional initial catalog setup, NOT normal deployment. No researched-but-unverified Walmart PLU candidates are automatically imported.

## Android

The Capacitor8 Android project is in `android/`, package `xyz.xanderxx.pluhub`, minimum Android7/API24, target API36. The packaged app uses HTTPS origin `https://plus.xanderxx.xyz`; `PLU_APP_API_BASE` can select another HTTPS origin at build time. It must not contain credentials or a path.

```sh
npm run android:sync
# With Android SDK and Java21 configured:
cd android
./gradlew assembleDebug
```

For a signed release, supply `PLU_KEYSTORE_PATH` and `PLU_STORE_PASSWORD` securely to Gradle; the keystore is PKCS12 with alias `pluhub`. Signing material stays outside Git. Package signing is a standard Android distribution requirement, not admin-device enrollment. CI builds a signed APK with encrypted repository secrets and uploads only the APK, never the keystore/password. No Firebase/account/API key is required.

The v1 reader is usable from its cached catalog offline; editing is online-only. There is no camera scanner in this version. Barcode format matches the previous website and still needs real checkout/scanner testing before relying on it at a register.

## Main API paths

- Public: `GET /api/items`, `/api/health`, `/api/events`.
- Website login/session: `POST /api/login`, `/api/logout`; `GET /api/me`.
- Cookie-authenticated desktop writes: `POST /api/items`, `PATCH/DELETE /api/items/:id`; CSRF header required. Send the current item revision on edits/deletes.
- Android login: `POST /api/app/login`; token returned only after valid credentials. `GET /api/app/me`, `POST /api/app/logout` use bearer authorization.
- Android writes: `POST /api/app/items`, `PATCH/DELETE /api/app/items/:id` use the bearer token.
- Authenticated activity/restore: `/api/audit` and `/api/app/audit`; `POST .../:id/restore`.

## Deployment precautions

1. Back up current source, package files, protected environment and a consistent SQLite snapshot using SQLite backup, including WAL-aware handling. Preserve any existing uncommitted work.
2. Build/test on staging and confirm catalog values survive schema migration.
3. Install runtime dependencies in staging on the correct host architecture. Do not copy x86 node_modules to ARM.
4. Preserve `.env` credential values and `data/`. Do not run the seeder, reset the live Git checkout or replace the database with a fixture.
5. Restart only PLU Hub under the verified existing PM2 manager. Verify other applications/PIDs were not restarted, existing login works, mobile web admin is blocked and the public/native read paths respond.
6. A prior source backup is not an automatic database rollback plan after new edits. Never overwrite new catalog changes or restore old DB/session snapshots blindly.

## Source provenance

The first staging-branch commit preserves the previously deployed, uncommitted UI/dependency baseline. The feature commit contains the redesign/Android/shared-API work. That baseline snapshot is not a claim of original authorship and was not made by resetting or cleaning the live checkout.

### Build-tool security compatibility

Use Node22 for the Android build tooling. Capacitor CLI/core/Android remain8.6.2. Scoped CLI overrides pin CommonJS cross-spawn7.1.1 and tar8.1.2, plus minimatch11.0.10, to remediate the build-dependency advisories without upgrading native Capacitor or changing server runtime dependencies. `npm ci`, the full audit, template-extraction/subprocess compatibility tests and Android CI validate the resolved tree. These tooling changes do not establish Play Protect clearance.

### Secure sign-in bridge numbers

The native SecureSession save boundary accepts only nonnegative JavaScript-safe integer JSON numbers (Integer/Long or finite integral Double). Capacitor8.6.2 PluginCall.getLong does not accept the Integer normally produced for small generation counters; rejecting that counter previously prevented encrypted storage before Keystore was reached. The strict reader fixes that transport mismatch, not an assumed corrupt key/password. Existing AES-GCM, storage/key format, token/expiry/cancellation fences, backup exclusions and fail-closed behavior stay unchanged, with no plaintext fallback. Actual SDK/JSON JVM tests reproduce the old getter failure; the JSON dependency is test-only. Phone sign-in/reopen acceptance remains separate from those tests.

### Safe sign-in stage diagnostics

2.6.3 is a diagnostic/hardening release, not a claim the remaining phone-specific cause is fixed. Secure save must read the encrypted preferences back and match the same token, expiry and generation before AND after optional widget display/job effects, under the existing lock. Old-account private preview clearing/encryption/write/readback remain required. Optional widget failures alone return a warning flag, never override failed persistence. The client authenticates only on an explicit persisted acknowledgement, otherwise revokes the issued token as before. Only fixed allowlisted PLU_SESSION_* categories appear; native messages/stacks/secrets are not exposed.

Historical2.6.3 used a raw absolute expiry upper check which can reject a legitimate full interval with clock offset.2.6.4 fixes that check as below; no actual phone clock fault was established. Keep the numeric2.6.2 fix, Keystore/AES-GCM/envelope, expiry fences and privacy. Do not clear app data/uninstall or send passwords/raw logs. If the error persists, report just the safe stage code; real sign-in/reopen confirmation remains outstanding.

### Clock-safe per-window timing and rolling persistence (2.6.4)

Canonical server expiry remains unchanged. Validate issuedAt/expiresAt as a positive interval no longer than30days; native captures a pre-request anchor after successful clear, bound to generation. Persist the earlier of canonical expiry and anchor+interval inside the existing AES-GCM record, never rebase on read. Complete/strict timing metadata is mandatory for new records; legacy two-field records keep their original strict validation. Widget server binding keeps canonical expiry; display alarm uses earlier local deadline. No clock manipulation, guessed leeway or extra lifetime. The clock foundation and rolling feature ship together in2.6.4. Renewal prepares a native-only generation/token/attempt-bound pre-request anchor without erasing the previous encrypted state. Commit uses the existing key and required encrypted readbacks before/after optional widget effects. A failed update restores ONLY the original encrypted envelope under unchanged identity/generation and proves its original deadline; otherwise RAM access fails closed without a transient destructive wipe. Normal private requests also validate native encrypted state so a lost server response never authorizes from a stale RAM-only deadline. Same-identity renewal does not auth-notify/reload unsaved floor drafts. The backend must be deployed first. After extended windows exist, old2.6.3 validation is not a safe rollback: retain compatible rolling validation and schema, prefer roll-forward, never restore a stale database. Physical sign-in/reopen/Keystore/launcher acceptance remains unverified by CI; Play Protect11 remains unresolved.

### My Badge brightness (Android)
Opening My Badge temporarily sets only the current Android activity window to full brightness. Close, Back/cancel, navigation, image failure, sign-out/session loss or native pause/stop/destroy restores the exact prior window override, including system-default/adaptive-follow. Repeated refreshes preserve that original value. Lifecycle and ordered generation leases reject late boosts and stale restores; resume clears the private view without automatically boosting again. No global brightness/slider/adaptive setting, permission, wake lock or preference changes. Missing/failing native support does not prevent authorized badge viewing; websites cannot force screen brightness. Hardware brightness/scanner/Play Protect acceptance is separate from host tests.
