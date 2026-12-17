# 2.6.7
- Android My Badge uses a temporary per-window maximum-brightness lease with exact previous-override restoration on close/lifecycle invalidation. No system settings/permissions or private data changes; web stays a no-op.

# PLU Hub changelog

## 2.6.6
- Replace the generic Hidden product workflow with signed-in-only **My Badge**, an original private PNG viewer with no PLU/product metadata fields.
- Add dedicated account-bound badge storage/read-only authenticated metadata/image routes; no public assets, URL bearer tokens or client disk/widget cache.
- Revoke RAM object URLs synchronously on close/Back/logout/observed expiry/account changes and discard stale binary responses. Preserve existing private hidden records and public catalogue/session/floor-list behavior.
- Real badge configuration is a separate private data import, never source/APK data. Scanner/phone acceptance and Play Protect clearance are not established by host tests.

## 2.6.5

- Add separate owner-only Hidden items with authenticated bottom navigation and explicit private creation/edit/delete.
- Enforce server-derived ownership, private no-store routes and revision conflicts without public catalogue/history/widget side effects.
- Keep hidden client contents/drafts RAM-only with logout/background/expiry and stale-response fences. No private photos or automatic conversion of public items.
- Existing signed updater identity, rolling native sessions and floor-list privacy stay unchanged. Physical-device acceptance and Play Protect clearance remain separate.

## 2.6.4
- Rolling Android sign-in: successful online server-validated foreground use renews the existing session for30days. Coalesced restore/resume/visible-online hooks only, no background/widget/GET/offline renewal or expired/revoked resurrection.
- Fix TIME_RANGE using validated server issuedAt/lifetime plus a native pre-request anchor and conservative local deadline inside authenticated ciphertext. Preserve canonical server expiry and strict legacy handling, without clock changes or grace.
- Renewal preserves identity/drafts and verifies encrypted persistence before/after optional widget effects. Failure retains only a verified prior encrypted record under unchanged generation; no new token, password storage or RAM fallback.
- Additive nullable renewed_at migration, original created_at and saved lists preserved. Compatible backend first; never roll back extended windows to the old fixed-origin validator or restore stale data.
- Tests/build/signature integrity do not establish phone sign-in/Keystore acceptance or Play Protect clearance. Do not bypass a protection block.

## 2.6.3

- Diagnostic/hardening update for sign-in still failing on confirmed2.6.2. Report only fixed safe native stage codes, never raw exceptions, tokens or device details. The remaining phone cause is not yet established.
- Require encrypted readback and exact token/expiry/generation postconditions before and after optional widget rendering/scheduling. Optional widget failures cannot mask a valid save or bypass a failed readback; required old-account preview clearing remains fatal.
- Require an explicit persisted acknowledgement before client authentication; preserve token revocation, cancellation, AES-GCM/key format, numeric fix, expiry policy and backup/privacy boundaries. No plaintext fallback, TTL tolerance, OAuth change, password reset, app-data clear or reinstall.
- Native/synthetic regressions are not hardware acceptance. If sign-in still fails, report only the PLU_SESSION_* code. Play Protect issue11 remains unresolved. Finish guest drafts/confirm account Saved before update.

## 2.6.2

- Refresh the patched build-only cross-spawn7.1.1 and compatible minimatch lock resolution for newly reported advisories, retaining the full audit gate and native Capacitor8.6.2.

- Fix secure-session save rejecting normal integer generation values at the JavaScript/native boundary before encryption. Strict safe-integer validation now accepts the actual bridge number types without string coercion or fractional truncation.
- Preserve Android Keystore AES-GCM, session cancellation/expiry checks, encrypted storage format, backup exclusions and widget privacy. No plaintext fallback, password change or app-data reset.
- Add an actual Capacitor PluginCall/JSON JVM regression and retain native test reports. Physical phone sign-in/reopen still needs confirmation; Play Protect issue11 is not cleared by this repair. Finish guest drafts and confirm account edits say Saved before updating.

## 2.6.1

- Remediate vulnerable Capacitor CLI build dependencies with scoped cross-spawn7.1.0/tar8.1.2 pins, preserving native Capacitor8.6.2 and runtime dependency versions; retain the full security audit gate.

- Reader keyboard Search/Enter completes the current search, dismisses input focus and brings results into view while preserving the exact query, categories, tags and favorites.
- Preserve IME composition and floor-list/editor Enter behavior. No new native plugins, permissions, dependencies, account/storage or backend changes.
- Finish guest drafts and confirm account edits say Saved before reload/update. Physical Android keyboard confirmation remains separate from software tests; unresolved Play Protect issue11 is not cleared by this patch.

## 2.6.0

- Two resizable Android home widgets: pinned public names/exact codes and a read-only preview of unchecked saved account-list rows, with tap-to-open and honest last-checked/shortened-preview states.
- Private widget preview uses separate Keystore AES-GCM encryption, account/session/expiry binding, stale-response/revision fences and backup/transfer exclusion. Guests remain ephemeral; no native widget editing, new password, service account or daemon.
- Reader Scan to find reuses the on-device scanner for exact code lookup. An online miss offers explicit Add item through normal authentication/review/Save; offline misses do not imply absence. Existing editor scanning, manual input and Back remain.
- Existing catalogue/data/backend/schema are unchanged. Finish guest drafts and confirm account edits are saved before reload/update. Saved account lists persist.
- Physical launcher/camera/Keystore/restart acceptance remains separate from software tests. Play Protect issue11 is unresolved; this release is not malware clearance or advice to bypass protection.

## 2.5.0

- Private signed-in account floor lists with strict ownership, bounded data and revision conflicts, separate from the public catalogue/audit stream.
- Guest drafts remain RAM-only; signing in asks before uploading existing guest work or switching to the saved account list.
- Android opaque30-day sessions remembered using Android Keystore AES-GCM encryption, revocable and excluded from backup/device transfer. No saved password or plaintext token fallback; legacy unbound sessions require re-login.
- Explicit pending/saved/offline/conflict status, stale-response guards and sign-out access from the floor-list panel. Login expiry does not delete the account list.
- Play Protect issue11 remains unresolved. This is a feature release, not malware clearance or a recommendation to bypass protection. Physical Keystore/reopen acceptance remains distinct from automated test evidence.


## 2.4.2

- Version-only release to test in-app update download, Android/Play Protect scan and user-confirmed installation.
- Same package/signing identity, catalogue, credentials and permissions; no runtime feature changes.
- After installation, Updates → Check now should report installed version2.4.2. Updating/restarting clears the RAM-only floor list.

## 2.4.1

- Add a session-only **Hide checked items** toggle to the sales-floor checklist. Completed rows can be restored without losing their text/check state; totals still include them.
- Keep add/newline/delete/focus, wrapped text and Android Back/reopen working with the filter.
- Keep all floor-list contents and the filter solely in the current page/app memory. No sharing, storage or catalogue writes.

This is the first GitHub-hosted release mirror. The already-published 2.4.1 APK also includes earlier deployed features: web/Android shared catalogue, dark-purple theme, tags/aliases/favorites/recent lookups, controlled bulk editing/audit undo/photos, on-device barcode capture and typed longer codes, Android Back handling and user-confirmed first-party updates.

GitHub assets are mirrors of the existing signed first-party APK, not rebuilt same-version replacements. Public provenance/checksums identify the original source and CI run. The app's normal updater host and signing identity remain unchanged. Physical Android/POS testing is not implied by automated checks.
