# Rebuild progress and resume checkpoint

## 2.3.7 Studio drafts and profile feedback

- [DONE] Traced workspace revisions and JA11 readback. Implemented localized draft protection and profile readback indicators in Studio, Quick Control, the preload and dispatcher.
- [DONE] TypeScript, the original 42 tests, source hygiene and Electron layout checks passed, including cross-window draft protection, tab navigation and local autosave.
- [DONE] All 43 unit tests, TypeScript, source hygiene and Electron layout tests passed. A simulated reconnect during a write cannot confirm or mislabel the newly attached JA11. Cancel, save, discard and exit dialogs were counted in the Electron test.
- [DONE] Built and verified the packaged x64 UI, offline portable restart and NSIS lifecycle. Upgrade from 2.3.6, profile preservation, shortcuts, same-version reinstall and uninstall passed.
- [DONE] Re-ran `node scripts/verify-release.mjs`: both x64 SHA-256 values, ZIP privacy, PE architecture, ASAR allowlist, attribution, portable marker and all 9,122 curve record checksums passed. `UPLOAD-GITHUB-v2.3.7` binaries and SHA256SUMS.txt match the manifest.
- Resume from this section when the user writes “lanjutkan”. Check git status, the last five commits and docs/audit/ARCHITECTURE.md first. Latest source commit: 3aa3848. Release package verification was re-run on 2026-12-08; its x64 artifacts are ready for manual GitHub upload.

## 2.3.7 desktop selection and drag behavior

- [DONE] Updated shared renderer input handling in app/ui/main.ts, app/ui/style.css and app/ui/App.vue. Text entry fields keep native selection. Graphs, labels and device art suppress native drag previews.
- [DONE] TypeScript, all 42 unit tests, hygiene and Electron layout QA passed. scripts/layout-qa.mjs covers selection, native drag cancellation, slider input and dragging an EQ handle.
- [DONE] Tested the packaged x64 UI, including dragging from the dB label across the graph to the device selector. The extracted ZIP passed offline startup and restart. The installer passed upgrade from 2.3.6, shortcut creation, offline startup, same-version reinstall and uninstall.
- [DONE] Verified the portable ZIP contains no user profile, checked all 9,122 curve checksums, and matched both release binaries and SHA256SUMS.txt in UPLOAD-GITHUB-v2.3.7 to dist. The extracted portable copy retains its data folder.
- Next manual step is to upload the files in UPLOAD-GITHUB-v2.3.7 using docs/releases/v2.3.7.md when ready to publish.

## 2.3.7 profile switching and USB notifications

- [DONE] First checks passed for all 42 unit tests, TypeScript, source hygiene, Git object integrity and parsing the two JSON files in the existing portable profile.
- [DONE] Implemented automatic five-band profile application, local edit persistence, preservation of the original USER1 and animated USB status.
- [DONE] scripts/quick-user1-readback-qa.mjs confirmed immediate switching on a physical JA11. USER2 retained a live -2 dB edit and returning to USER1 restored the original five bands and 12 dB preamp. scripts/auto-sync-profiles-qa.mjs checked both USB notifications by withdrawing and restoring device visibility.
- [DONE] Built Windows x64 ZIP and NSIS packages. scripts/verify-release.mjs passed both artifact hashes, privacy checks and all 9,122 offline curve record checksums.
- [DONE] Portable and installed offline tests passed. The NSIS upgrade from 2.3.6 retained its test profile. Shortcuts, reinstall and uninstall passed. The three upload files match dist. Refreshed the two changed binaries in the user's extracted portable copy after exit, preserving its data directory.
- Next manual step: publish the files in UPLOAD-GITHUB-v2.3.7 when ready, using docs/releases/v2.3.7.md for the release notes.

## 2.3.7 dropdown alignment

- [DONE] Aligned the dropdown, band pager and Quick Control indicators in App.vue, QuickControl.vue, style.css and chevron-down.svg. Updated the README and docs/releases/v2.3.7.md.
- [DONE] Typecheck, all 42 unit tests and source hygiene passed. scripts/layout-qa.mjs passed from 800 x 580 to 1920 x 1080, including light/dark Studio, keyboard format selection and Windows forced colors.
- [DONE] Packaged x64 portable and NSIS builds. Release verification passed for both hashes, PE architecture, privacy and 9,122 curve records. Portable offline startup, restart, simulator, worker and DPAPI passed. The two binaries and checksum file in UPLOAD-GITHUB-v2.3.7 match dist.
- [DONE] NSIS upgraded the seeded 2.3.6 profile to 2.3.7. Installed offline smoke, shortcuts, same-version reinstall and uninstall passed. The upload folder is ready.

## 2.3.6 removable factory presets

- [DONE] The dispatcher, settings and library loader now persist factory removals. Studio and Quick Control support individual removal. Studio includes bulk removal and restoration. Typecheck passed.
- [DONE] All 42 unit tests, source hygiene and layout QA (800 x 580 through 1920 x 1080) passed.
- [DONE] The unpacked x64 app passed individual and bulk removal, cross-window synchronization, restart and restore in a disposable profile.
- [DONE] The extracted portable ZIP passed offline startup, UI removal and restore, restart and DPAPI. The release verifier checked the machine type, curve data, ZIP privacy and checksums. Both binary copies and SHA256SUMS.txt in UPLOAD-GITHUB-v2.3.6 matched dist.
- [DONE] The installed app passed the same library and restart tests. The x64 NSIS upgrade from 2.3.5 preserved the seeded profile, then shortcuts, reinstall and uninstall passed. Release files are ready for upload.

## 2.3.5 preset cleanup and release privacy

- [DONE] QuickControl.vue and dispatcher.ts implement reversible list cleanup. PresetLibrary.vue filters personal presets and confirms deletion. App.vue links to the author and repository, with attribution in About. README.md and docs/releases/v2.3.5.md describe sharing the original packages.
- [DONE] Typecheck, layout QA and 41 unit tests passed. scripts/verify-release.mjs checks the original ZIP for private files. scripts/packaged-smoke.mjs checks that a fresh profile starts signed out with only factory presets.
- [DONE] Installed x64 QA confirmed both GitHub destinations, list cleanup and restoration, Studio deletion confirmation, a signed-out fresh profile, offline restart and DPAPI. The v2.3.4 upgrade, same-version reinstall and uninstall passed in an isolated installation.
- [DONE] The extracted ZIP passed fresh startup, preset cleanup and restoration, offline restart and DPAPI. The ZIP inventory contained no portable user data, private settings or account vault. Both package hashes and SHA256SUMS.txt were checked in UPLOAD-GITHUB-v2.3.5. The release is ready for upload.

## 2.3.4 Quick Control preset library and wallpaper

- [DONE] QuickControl.vue groups personal and factory presets with creation, deletion and visibility controls. App.vue and dispatcher.ts persist wallpaper changes for the targeted window and discard superseded image reads.
- [DONE] Typecheck and 40 unit tests passed, including independent preset copies and clearing a wallpaper while a theme save is queued. Electron layout QA passed at 800 x 580 through 1920 x 1080.
- [DONE] scripts/packaged-smoke.mjs and scripts/quick-dismiss-qa.mjs passed on the extracted ZIP. Both x64 packages matched the release manifest, including the copies in UPLOAD-GITHUB-v2.3.4. English release notes are in docs/releases/v2.3.4.md.
- [DONE] scripts/test-installers.ps1 verified upgrade from v2.3.3 with a seeded profile, the installed application's offline UI and restart, shortcuts, reinstall and uninstall. Both release packages are ready for upload.

## 2.3.3 profile switching and layout

- [DONE] Updated the shared profile command and the Studio, Devices and Quick Control selectors. Saved profile selection should apply to a ready JA11. Empty slots should remain available for setup without a hardware write.
- [DONE] Typecheck, 38 unit tests, hygiene and Electron layout QA passed. The Devices profile cards fit at 800 x 580 and 1920 x 1080. README.md and docs/releases/v2.3.3.md contain the new English project and release descriptions.
- [DONE] Both artifacts in UPLOAD-GITHUB-v2.3.3 matched dist/release-manifest.json. The extracted ZIP, installed app, upgrade from 2.3.2, same-version reinstall and uninstall passed. scripts/verify-release.mjs verified the two x64 artifacts and 9,122 original curve checksums.
- [WAITING_USER_HARDWARE_TEST] Next, on the JM12/JA11 switch between two saved profiles, return to USER1, and compare a fresh hardware read with each saved profile. The device was absent during 2.3.3 QA.

## 2.3.2 community library and x64 packages

- [DONE] The packaged 2.3.1 client returned seven public results for renka without login. Local search was scoped to saved presets and community search inherited the connected DAC. app/ui/PresetLibrary.vue now exposes public search directly and defaults community browsing to all devices.
- [DONE] scripts/package.mjs targets x64. scripts/compact-curves.mjs shares identical point arrays for 4,566 targets. scripts/verify-release.mjs reconstructed all 9,122 records and matched their original hashes. Live community browsing returned 20 items; all-device and JA11-scoped searches returned seven for renka. The physical DAC was absent during the service test.
- [DONE] Both final x64 packages passed offline startup, Quick Control, persistence, local fit and DPAPI tests. NSIS passed upgrade from 2.3.1, reinstall and uninstall. Installer (112,191,809 bytes), portable ZIP (151,956,004 bytes) and SHA256SUMS.txt are ready in UPLOAD-GITHUB-v2.3.2. The current release request is complete.

## 2.3.1 active USER1 readback

- [DONE] Fixed the flat USER1 preview when returning from another local profile while hardware USER1 is active. Quick Control and the Devices editor use the same read-only lookup. Files include app/desktop/dispatcher.ts, app/hardware/host.ts and app/ui/App.vue.
- [DONE] scripts/quick-user1-readback-qa.mjs tested the packaged x64 app with the physical JA11. Returning from USER2 and USER5 restored the 12 dB preamp and five DAC bands with zero writes. All 37 unit tests, typecheck and hygiene passed.
- [DONE] The ia32 app also passed physical JA11 testing, including Devices > Edit in Studio. Both portable ZIPs passed extraction and offline restart; both NSIS installers retained the saved preset on upgrade from 2.3.0 and passed reinstall and uninstall on Windows x64. Four binaries and SHA256SUMS.txt are in UPLOAD-GITHUB-v2.3.1 and match docs/audit/release-manifest.json.
- [WAITING_USER_HARDWARE_TEST] Native 32-bit Windows remains the outstanding platform check. On that OS run scripts/packaged-smoke.mjs --portable ia32 and scripts/test-installers.ps1 -Architecture ia32.

## 2.3.0 Quick Control and Studio

- [DONE] Studio and Quick Control share the current preset, unsaved edits and selection of USER1 through USER5. The flyout previews the curve, shows DAC preamp separately and follows Studio appearance by default. The close button and Esc work after reopening. Files include app/desktop/dispatcher.ts, app/desktop/main.ts, app/ui/App.vue, app/ui/QuickControl.vue and scripts/quick-dismiss-qa.mjs.
- [DONE] Typecheck, 36 unit tests and source hygiene passed. Both freshly extracted ZIPs and both installed apps passed two-window synchronization, profile switching, theme, simulator apply, gain, offline restart, optimizer and DPAPI checks on Windows x64. Both NSIS installers retained a saved preset on upgrade from 2.2.1 and passed same-version reinstall and uninstall.
- [DONE] Four release files and SHA256SUMS.txt are in UPLOAD-GITHUB-v2.3.0. Their hashes match docs/audit/release-manifest.json. A screenshot of the packaged flyout is in build/qa/quick-control-2.3.0.png.
- [WAITING_USER_HARDWARE_TEST] Next, attach the JM12 with JA11 firmware, select a saved five-band local profile, confirm Apply to USER1, then read the DAC in Studio and compare the preamp and bands. Native 32-bit Windows testing is also pending.

## 2.2.1 Windows downloads and Quick Control

- [DONE] Restored individual x64 and ia32 release targets and architecture checks in scripts/package.mjs and scripts/verify-release.mjs. Added a persistent Close button, Escape handling and tray toggle in app/ui/QuickControl.vue and app/desktop/main.ts.
- [DONE] Typecheck, 36 unit tests and source hygiene passed. Both fresh ZIPs and both installations passed scripts/quick-dismiss-qa.mjs, offline startup, restart, simulator, optimizer and DPAPI tests on Windows x64. The flyout fits its header and footer while resizing on device changes.
- [DONE] The x64 installer upgraded an ia32 2.1.5 test installation to x64 2.2.1 and retained the saved preset. Both installers passed reinstall and removal. Four verified release files plus SHA256SUMS.txt are in UPLOAD-GITHUB-v2.2.1. The current manifest is docs/audit/release-manifest.json.
- [WAITING_USER_HARDWARE_TEST] Native 32-bit Windows acceptance remains open. The optional x64 JA11 check reported absent in this session. To repeat, attach the DAC and run scripts/auto-sync-profiles-qa.mjs with the packaged x64 executable.

## 2.2.0 automatic USB sync and local EQ profiles

- [DONE] The USB host reads the current scene, preamp and five bands when the JA11 appears. Studio and Devices receive the same snapshot. Relevant files include app/hardware/host.ts, app/desktop/main.ts, app/desktop/contracts.ts, app/desktop/hardware-preload.ts and app/ui/App.vue.
- [DONE] Devices offers five independent local EQ profiles. scripts/auto-sync-profiles-qa.mjs saved five distinct gains, restarted the x64 app, checked each profile and read back the attached JA11. Removing and restoring the real interface from the enumeration results updated Devices and Studio automatically with zero EQ writes.
- [DONE] Typecheck, 36 unit tests, package hygiene, portable offline restart and NSIS install, 2.1.5 upgrade, reinstall and uninstall passed. scripts/verify-release.mjs verified both x64 packages. UPLOAD-GITHUB-v2.2.0 holds verified copies and SHA256SUMS.txt. The Windows x64-only requirement supersedes earlier multi-architecture release targets.
- [WAITING_USER_HARDWARE_TEST] For a literal cable test, start Studio with the JM12 unplugged, plug it in, then unplug and reconnect. Check that the active scene, preamp and five bands return without clicking Scan or Sync. The automated test exercised the real DAC with software-controlled visibility.

Developer: Rama Armytha (Rama-X2). License: GNU GPLv3.
Repository: https://github.com/Rama-X2/fiio-control-desktop
Updated: 2026-11-29 (Asia/Jakarta).

## Resume contract

On "lanjutkan" or a resumed session, read this file, ARCHITECTURE.md,
`git status`, and `git log -n 5`. Continue the next unfinished item below.
Do not reset the workspace, repeat the audit, or modify the legacy backup.
Work branch: `codex/clean-desktop-rebuild`.
Protected backup: `backup/legacy-local-9a6b421` at
`9a6b421269c00bc5ee20ee7e95a62529afc7c1ee`.

## Stages

1. [DONE] Pure TypeScript registry, capability/preset schemas, codecs and fixtures.
2. [DONE] Transport/session core, strict state machine, simulator and cancellation; physical model verification remains waiting below. Electron host wiring belongs to stage 3.
3. [DONE] Offline persistence/migration, clean Vue Studio/Quick Control, shared commands.
4. [DONE] DPAPI auth vault, official encrypted clients, cache/outbox and integration tests; real account verification remains waiting.
5. [DONE] Full real curve snapshot, local optimizer worker, format converters and evidence-based family codecs. Physical transport gates are explicit in ADAPTER_STATUS.md.
6. [DONE] Hotkeys/favorites/tray/startup/shortcuts/OSD, localization, asset cleanup and visual/restart tests. Hardware-absent capabilities remain explicitly disabled.
7. [DONE] Portable ZIPs/folders and NSIS x64/ia32 built and tested. Checksums in release-manifest.json. Hardware and real-account gates below remain open.

## Completed submodules

- [DONE] Audit checkpoint committed as `4bd1a64`; source baseline remains intact.
- [DONE] Created this live progress tracker before implementation changes.
- [DONE] Stage 1: `app/domain/preset.ts`, `app/hardware/registry.ts`, `app/hardware/protocols/{hid,serial}.ts`, `tests/core.test.ts`, `scripts/test.mjs`, `tsconfig.json`, pinned package/lockfile.
- [DONE] Eight reference wire vectors, CRC, framing, fragmentation, correlation, unknown/ambiguous identity, finite ranges and immutable preset validation.
- [DONE] Pinned Electron 45.4.1, Vue 3.5.46, TypeScript 7.0.2, Vite 8.3.8, esbuild 0.28.2 and Playwright 1.65.1. Removed obsolete electron-packager.
- [DONE] Stage 2: `app/hardware/{session,simulator,transports,generic-adapter}.ts`, `tests/session.test.ts`. Strict lifecycle, bounded requests, single-flight transactions, generation invalidation, listener cleanup and readback-gated preset application.
- [DONE] Explicit simulator uses real HID framing; hardware transport does not accept simulator descriptors automatically. USB/Bluetooth models without verified Windows descriptors remain unavailable.
- [DONE] Stage 3 submodule: atomic repository, valid-backup recovery, strict legacy migration, appearance schema and shared main-process dispatcher. `tests/persistence.test.ts` passes; total 12 tests pass.
- [DONE] Stage 3 shell: `app/desktop/*`, `app/ui/*`, `app/hardware/host.ts`, `app/domain/settings.ts`, `vite.config.mjs`, `scripts/{build,smoke}.mjs`. Clean Vue Studio/Quick Control, sandboxed dedicated hardware renderer, validated sender/frame IPC, wallpaper validation and independent appearances.
- [DONE] Electron UI smoke: offline/no-DAC startup, local save, simulator apply/readback, shared Quick Control, all windows sandbox/contextIsolation/webSecurity on and Node integration off. Screenshots `build/qa/studio-dark.png` and `quick-dark.png` visually inspected.
- [DONE] Workspace runtime ACL needed read/execute for Chromium AppContainer; applied only to `node_modules/electron/dist`. No browser security flags disabled.
- [DONE] Stage 4: `app/cloud/*`, account/cloud UI and main service integration. Password/mobile grants, actual captcha, encrypted user-info, async DPAPI vault, distinct cached/expired/online states, account-isolated encrypted PEQ requests, persistent uncertain-write outbox and bounded read retry/deduplication.
- [DONE] Live public service checks: encrypted official PEQ list decrypted successfully (one record requested); real server captcha returned. No account login or cloud mutation performed. Official list uses `totalRows`, community uses `totalRow`, verified against separate reference call sites.
- [DONE] Real Windows async safeStorage encryption/decryption passed in Electron; ciphertext does not contain test plaintext. Passwords are not persisted.
- [DONE] Public snapshot downloaded all 9,122 listed records: 4,544 measurement and 4,578 target curves, zero failed/missing. `scripts/snapshot-curves.py` is resumable; `scripts/pack-curves.mjs` validates all SHA-256 hashes and emits 92 compressed shards plus catalogue index to keep ia32 memory bounded.
- [DONE] Stage 5 DSP submodule: `app/domain/{biquad,curves,optimizer,formats}.ts`, worker/cache repository, K17 quantization tables and BT11 framing. 20 Node tests pass. Real official optimizer fixture captured in `tests/fixtures/official-optimizer.json`; local fit RMS 0.336 dB versus official fixture 1.283 dB on that single requested equalization curve (not a general superiority claim).
- [DONE] Stage 5 UI integration: Auto-EQ offline selectors/fitting, response plot, safe preamp, native import/export and drag/drop. Electron worker smoke passed against actual measurement 4 / target 2 (10 bands, RMS 1.099 dB). Aggregate requested correction is bounded to prevent stacked boosts into measurement nulls.
- [DONE] `docs/audit/ADAPTER_STATUS.md` records physical transport gates and explicitly unsupported format variants. No fabricated native USB/Bluetooth mapping or firmware writes.
- [DONE] Stage 6: persisted global shortcuts with collision reports; favorites 1-9, next/previous, EQ and global-gain commands share dispatcher; OSD appears only after successful operations. Tray startup/start-minimized/shortcut/exit actions implemented. Unsupported DAC mute/volume remain capability-gated.
- [DONE] Built-in presets immutable; editing creates a local copy. Cloud update/delete controls and firmware catalogue metadata check added without automatic firmware download/flash.
- [DONE] Removed legacy `src/` and `web_offline/`, including seven corrupt PNGs; preserved untracked original portable reference and backup branch. Copied 28 APK PNGs after signature/SHA-256 verification, with local SVG device/avatar fallbacks.
- [DONE] Vue template type checking enabled with `vue-tsc` 3.3.14 and TypeScript 6.0.3 (TS 7 native compiler is not yet compatible with this checker).
- [DONE] Runtime corrected to Electron 43.8.12 for both architectures. Electron 44+ removed ia32; 43.x is the last supported ia32 series, through January 2027. Source: https://www.electronjs.org/blog/electron-43-0 . Official npm checksum manifest contains both target archives.
- [DONE] Electron 43.8.12: core smoke and visual QA pass, including actual DPAPI, offline optimizer, dark/light, independent accents, Indonesian, verified images, restart settings, editable text selection, IPC isolation and native Windows shortcut in test profile. Screenshots: `build/qa/*`.

## External verification

- [WAITING_HARDWARE_OR_LOGIN] Physical-device and live-account checks remain separate from simulator/fixture tests.
- [DONE] The JM12 running JA11 firmware passed USB write and readback tests. The user also reported successful audible reapplication of SubBass Overdrive.
- [WAITING_USER_LIVE_LOGIN] No FiiO account used. Error/fixture flows completed; live sign-in and disposable cloud mutations require a real account.

## Files and latest validation

- `docs/audit/REPORT.md`, `ARCHITECTURE.md`, `ACCEPTANCE.md`: accepted design and baseline.
- `docs/audit/protocol-vectors.json`: CRC and wire fixtures, static reference provenance.
- Stage 7 files: scripts/package.mjs, scripts/verify-release.mjs, scripts/packaged-smoke.mjs, scripts/test-installers.ps1, scripts/hygiene.mjs, app/desktop/{curves,main}.ts, package/lockfile, release workflow, README.md, THIRD_PARTY_NOTICES.txt and this audit directory.
- [DONE] Four checksums, runtime pins/PE machine, ASAR contents, unpacked worker and all snapshot shards verified. Fresh extraction of each ZIP and both NSIS installations passed offline simulator, fitting, DPAPI and restart. Same-version reinstall and uninstall passed on Windows x64. Results: build/qa/{packaged,installed}-results-{x64,ia32}.json. Legacy shortcuts restored by hash.
- Stage 7 baseline validation included Vue/TypeScript, 21 Node tests, production build and Electron smoke and visual/restart QA on 43.8.12. Current results appear under 2.1.5 below.
- Test runner bundles with esbuild then uses Node test runner; tsx was removed because its OS-user lookup fails in this sandbox.
- Dependency audit: six moderate build-tool dependency advisories remain for release review; zero high after removal of old packager.

## Exact next actions

1. [WAITING_USER_HARDWARE_TEST] Capture descriptors and firmware and verify preset behavior on additional DAC models when available.
2. [WAITING_USER_LIVE_LOGIN] Sign in using the official captcha, restart offline/online, then create, update, read back and delete a disposable preset.
3. [TODO] On matching test systems exercise native 32-bit Windows, exclusive-mode hotkeys and multi-monitor tray placement. This host runs Windows x64 with one display.

## Commit ledger

- Audit: `4bd1a64`.
- Stage 1: `e702369`.
- Stage 2: `2435dbf`.
- Stage 3: `e1cd6b3`.
- Stage 4: `62f0afe`.
- Stage 5: `8e5df90`.
- Stage 6: `aa09c22`.
- Stage 7: commit titled `build(windows): package and verify portable and NSIS releases` on the work branch.

## 2.0.1 JA11 and appearance update

- [DONE] app/hardware/{ja11,host,registry,transports,session}.ts, HID response codec, Electron device permission and Studio read command. Physical JA11 firmware and five-band/preamp reads passed on the attached Windows device. Evidence in JA11.md.
- [DONE] app/desktop/main.ts checks FiiO HTTPS availability without blocking local work. app/ui and app/domain/settings.ts use crimson by default, indigo and custom colors for each window, real JA11 artwork and labeled chart axes.
- [DONE] 24/24 Node tests, Vue typecheck, hygiene, no-device smoke, custom color picker/restart and visual QA passed. Portable x64 successfully read the physical JA11 through its normal Studio command. Blocking and restoring network access updated the FiiO service indicator while the DAC stayed connected.
- [DONE] Both packaged architectures passed physical JA11 readback, HTTPS status/recovery and offline ZIP tests. Both NSIS installers passed per-user install, restart, reinstall and uninstall. Four hashes verified in release-manifest.json.
- [WAITING_USER_HARDWARE_TEST] Future device-write validation is separate from completed JA11 detection and readback.

## 2.1.0 desktop workspace

- [DONE] Native Windows title bar, larger Studio rack, editable graph, master gain, reset and automatic five-band readback. Files: app/ui/{App,ResponsePlot}.vue, app/ui/style.css and app/desktop/{main,dispatcher}.ts.
- [DONE] The PresetLibrary and AutoEq views provide searchable public PEQ cards, nine original profiles, tuned targets, local fitting and three comparison traces. The live workspace test found Renka-X2 by search, exercised drag/revert and opened a fitted preset in Studio.
- [DONE] app/hardware/{ja11,host}.ts reads the physical JA11 scene (USER1 observed). tests/workspace.test.ts covers slot readback mismatch, invalid slots, target tuning and original profile data. Typecheck, source hygiene and 28/28 unit tests passed.
- [DONE] scripts/{verify-release,workspace-live,packaged-smoke}.mjs passed on both architectures. SHA-256 values for both ZIPs and both NSIS installers are in release-manifest.json and dist/SHA256SUMS.txt. Both portable builds read USER1, found the Renka-X2 preset and passed offline DPAPI/persistence/worker checks after fresh extraction.
- [DONE] scripts/test-installers.ps1 passed x64 and ia32 install, offline runtime, restart, same-version reinstall and uninstall on Windows x64. Both prior shortcut hashes were checked on restore when present. Installer results are in build/qa/installed-results-{x64,ia32}.json.
- [TODO] Next physical test, once authorized: compare the active slot before and after an explicit change and verify restoration on the same firmware. Native 32-bit Windows and cross-version installation remain separate acceptance items.
- [WAITING_USER_HARDWARE_TEST] Physical slot changes and PEQ writes require separate verification. [WAITING_USER_LIVE_LOGIN] A signed-in cloud preset round trip awaits a real account.

## 2.1.1 responsive layout

- [DONE] app/ui/{App.vue,style.css}, app/desktop/main.ts and app/domain/settings.ts provide a light initial theme, compact and full-size band editing, and a scrollable workspace without an outer scrollbar. Settings preserve the user's saved palette.
- [DONE] scripts/layout-qa.mjs exercised 800x580, 960x700, 1240x800, maximized 1920x1032, fullscreen 1920x1080 and Quick Control. All Studio commands fit at each size. End scrolled the library, and Auto-EQ fit at minimum size. Screenshots in build/qa/layout-*.png.
- [DONE] Typecheck, 28 unit tests, source hygiene, simulator smoke and visual/restart QA passed. The attached JA11 returned USER1 and five bands in the new Studio. Public preset search and local Auto-EQ passed.
- [DONE] Both fresh ZIP extractions passed offline startup, restart, persistence, simulator, optimizer and DPAPI. Both NSIS installers passed install, reinstall and uninstall on Windows x64. All four SHA-256 hashes matched release-manifest.json. The local release files are in dist.
- [WAITING_USER_HARDWARE_TEST] A physical JA11 slot change awaits separate testing. [WAITING_USER_LIVE_LOGIN] The authenticated cloud preset round trip remains pending.

## 2.1.2 public presets, connectivity and device catalogue

- [DONE] Reproduced the missing deviceType error against the live public service and verified the all-device filter with an anonymous search.
- [DONE] app/desktop/main.ts and app/ui/PresetLibrary.vue now search the anonymous PEQ service without a DAC, distinguish cache, errors and empty results, and invalidate stale connectivity probes. Packaged x64 returned seven results for renka, detected a blocked connection, retained cached results and recovered.
- [DONE] app/ui/catalogue-art.json and scripts/sync-device-art.py map 68 of 78 models to validated official images. Device tools link to official driver compatibility and firmware instructions. Firmware catalogue returned JA11 version 2.20 during QA.
- [DONE] Quick Control uses one preset selector in a 410 px tall window. Selecting Gentle bass without a DAC opened that exact preset in Studio. Typecheck, 28 unit tests and source hygiene passed.
- [DONE] The x64 portable ZIP passed clean extraction, offline startup, restart, DPAPI and local fitting. The x64 installer passed install, shortcut checks, reinstall and uninstall. Source and layout regression suites passed.
- [DONE] Packaged ia32 passed the anonymous search, simulated network loss, cache recovery, compact Quick Control and artwork checks. Both architectures read five EQ bands and active slot USER1 on the attached JA11, found Renka-X2 and completed the Auto-EQ editor workflow.
- [DONE] The ia32 portable ZIP passed fresh extraction, offline startup, restart, simulator, DPAPI and local fitting. The ia32 NSIS installer passed install, shortcut checks, offline runtime, same-version reinstall and uninstall on Windows x64.
- [DONE] scripts/verify-release.mjs verified both PE architectures, packaged attribution, curve resources, release contents and all four SHA-256 checksums. The combined 2.1.2 manifest is docs/audit/release-manifest.json. Local packages and SHA256SUMS.txt are in dist.
- [WAITING_USER_HARDWARE_TEST] Physical writes and native Windows 32-bit checks remain open. [WAITING_USER_LIVE_LOGIN] A private preset round trip requires an account. Follow the exact next actions above for those checks.

## JA11 live EQ and preset application

- [DONE] Traced official slot, band, global gain and Handpicked apply paths; recorded the missing write acknowledgement in JA11.md.
- [DONE] app/hardware/{ja11,host,session,transports}.ts and app/desktop/dispatcher.ts use independent hardware readback. Physical USER1 cloud apply, cancellation, five slot transitions and gain edits passed, followed by restoration. tests/ja11-live.test.ts covers incompatible layouts and rollback.
- [DONE] app/ui/{App,PresetLibrary,ResponsePlot}.vue implement live parameter controls, filter-only graph and USER1 confirmation. app/desktop/official-window.ts hands USB to the isolated manufacturer controls and resumes Studio when closed. Official page load, device choice and reconnection passed.
- [DONE] v2.1.3 x64 and ia32 were built and all four SHA-256 checksums passed scripts/verify-release.mjs. Both fresh ZIP extractions passed offline startup, restart, simulator, optimizer and DPAPI. scripts/ja11-live-eq.mjs verified five scenes, live faders, frequency, Q, filter, drag and Handpicked USER1 apply on both builds, then restored the saved curve and original scene. scripts/official-controls-qa.mjs reached /equalizer/custom via the official Connect device, USB, Connect and JA11 chooser on both builds. Studio reacquired the DAC on close.
- [DONE] Both NSIS builds passed install, shortcut validation, offline startup, restart, same-version reinstall and uninstall on Windows x64. Results are in build/qa/installed-results-{x64,ia32}.json. The four local release files and SHA256SUMS.txt are in dist.
- [WAITING_USER_HARDWARE_TEST] Native 32-bit Windows and additional DAC models. [WAITING_USER_LIVE_LOGIN] Private account synchronization. Next checks are listed under Exact next actions.

## 2.1.4 Quick Control and Auto-EQ

- [DONE] app/ui/QuickControl.vue, app/hardware/compatible.ts and app/desktop/dispatcher.ts filter presets for the connected DAC and expose verified USER1 apply, scenes, preamp and EQ in the flyout.
- [DONE] app/ui/AutoEq.vue, app/domain/optimizer.ts and app/desktop/curves.ts implement tuning, local import, filter editing and device comparison. The build, initial 31 unit tests and source hygiene passed.
- [DONE] scripts/quick-fit-qa.mjs exercised the physical JA11 picker, cancellation, confirmed five-band USER1 readback, preamp and Vocal selection. Original USER1 and scene 3 were restored and verified. The Auto-EQ check fitted catalogue and imported measurements, edited a band and compared five traces. scripts/layout-qa.mjs checked 800x580 through fullscreen. All 33 unit tests passed.
- [DONE] Both packaged architectures passed scripts/quick-fit-qa.mjs on Windows x64. The five filters displayed in Auto-EQ matched a fresh USER1 readback after Apply. Quick Control then applied a library preset and verified gain and scene changes. Both runs restored the user's original USER1 and slot. The x64 ZIP passed fresh extraction, offline startup, restart, simulator, optimizer and DPAPI.
- [DONE] scripts/verify-release.mjs verified the PE architectures, packaged curve checksums and all four artifact hashes against docs/audit/release-manifest.json. The x64 installer passed installation, restart, reinstall and uninstall. Online public search returned seven matches for renka and recovered after simulated network loss. Theme, localization and restart checks passed.
- [DONE] The ia32 NSIS installer passed install, shortcut checks, offline startup, restart, same-version reinstall and uninstall. A fresh extraction of the ia32 ZIP passed portable data, restart, simulator, optimizer and DPAPI on Windows x64. Both x64 and ia32 release packages are in dist with SHA256SUMS.txt.
- [WAITING_USER_HARDWARE_TEST] Native Windows 32-bit and other DAC models. [WAITING_USER_LIVE_LOGIN] Private account sync. Follow the environment-specific checks under Exact next actions when those environments are available.

## 2.1.5 repeated USER1 application

- [DONE] Traced Studio, Quick Control, cloud presets and Auto-EQ to preset.apply. Compared app/hardware/ja11.ts with the bundled FiiO Web Handpicked and device controller. The desktop skipped writes for matching registers. The reference sends all five bands followed by global gain even when USER1 is already selected.
- [DONE] app/hardware/{ja11,host}.ts now replay the complete preset on explicit Apply and verify final parameters and scene. tests/ja11-live.test.ts covers retained registers, switching from Bypass, live edits and rollback. All 36 tests, typecheck and hygiene passed.
- [DONE] scripts/ja11-reapply-qa.mjs ran on the attached JA11-profile DAC. Two consecutive applications of the saved USER1 values each produced the five expected USB band payloads and the expected global gain payload. Independent readback and original scene restoration passed.
- [DONE] Both packaged runtimes passed scripts/ja11-reapply-qa.mjs on the attached unit. The x64 Studio also applied the reported Renka-X2 SubBass Overdrive from Handpicked, compared all parameters, then restored the original USER1 contents and slot 3. The x64 ZIP passed fresh extraction and offline restart.
- [DONE] The ia32 Quick Control and Auto-EQ tests passed on the physical DAC and restored USER1 and scene 3. Fresh portable extractions passed offline startup, restart and persistence on both architectures. Both NSIS installers passed installation, offline runtime, reinstall and removal on Windows x64. scripts/verify-release.mjs verified the four hashes and packaged resources. docs/audit/release-manifest.json records v2.1.5. UPLOAD-GITHUB-v2.1.5 contains verified copies of the two ZIPs, two installers and SHA256SUMS.txt.
- [DONE] The user reported that reapplying SubBass Overdrive on the JM12 worked in their listening test. No instrumented analog measurement was provided.
- [DONE] scripts/test-installers.ps1 and scripts/upgrade-preset-qa.mjs exercised the x64 upgrade from 2.1.4 to 2.1.5. The upgraded app loaded the complete preset created by the earlier app in the same isolated profile. Offline startup, reinstall and uninstall passed.
- [DONE] The ia32 upgrade on Windows x64 passed the same preset comparison, offline startup, reinstall and uninstall. Run `./scripts/test-installers.ps1 -UpgradeFrom 2.1.4 -PreserveExistingShortcuts` to repeat both architecture checks.
