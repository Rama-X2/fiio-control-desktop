# FiiO Control Desktop v2.3.7 for Windows x64

FiiO Control Desktop is an independent Windows app by Rama Armytha (Rama-X2) for editing parametric EQ, managing presets and controlling compatible FiiO and JadeAudio hardware. Use Studio for detailed edits or open Quick Control from the Windows system tray to switch profiles while listening.

## Download

Choose a Windows x64 package from the [v2.3.7 release](https://github.com/Rama-X2/fiio-control-desktop/releases/tag/v2.3.7).

| Edition | File | Getting started |
| --- | --- | --- |
| Installer | FiiO-Control-Setup-2.3.7-x64.exe | Run the installer and follow the prompts. |
| Portable | FiiO-Control-Portable-2.3.7-win-x64.zip | Extract the entire ZIP to a writable folder, then launch the application from that folder. |

## Using profiles on the JA11

Studio and Quick Control share five local EQ profiles, USER1 through USER5. Choose a saved profile to apply its settings to the connected JA11. The five profiles live on your PC. The JA11 receives the selected profile in its USER1 hardware slot. To check the current hardware settings, choose **Read EQ from DAC** in Studio.

You can edit presets and use the bundled Auto-EQ data offline. Browsing online presets and signing in require a connection to FiiO services. See the [release notes](docs/releases/v2.3.7.md) for this version.

## Offline features

- Clean Vue 3 / TypeScript Studio and independent Quick Control flyout.
- Local presets, favorites, persistence and recovery. Editing a factory preset saves a personal copy. You can remove the factory entry and keep your copy.
- Parametric response chart, seven filter types and combined-response anti-clipping preamp.
- Full official snapshot: **4,544 measurements and 4,578 targets**, retrieved 21 November 2026, with original source metadata and SHA-256 checksums.
- Local constrained Auto-EQ optimizer in a worker, with RMS fitting error and safe preamp. No synthetic replacement for unavailable curves.
- FiiO/canonical JSON, Equalizer APO, Peace, Wavelet GraphicEQ and Squiglink APO/response-data import/export. Sampled curves require a labeled approximate fit; unsupported directives fail explicitly.
- English default and Bahasa Indonesia, light/dark themes, six accents and independent Studio/flyout wallpaper and blur.
- Tray, customizable shortcuts, favorites 1-9, next/previous preset, EQ/global gain and success-only OSD.

## Hardware status

Startup and USB reconnection automatically read the current scene, preamp and five EQ bands on a supported JA11.

Choose USER1 through USER5 in Studio, Devices or Quick Control. A connected JA11 immediately plays the selected profile through its physical USER1 slot. First use preserves the DAC's existing USER1 curve. Unused profiles 2 through 5 start flat at 0 dB. Valid Studio profile edits are saved on this PC automatically and can be heard live on a connected JA11. Use **Copy Studio EQ to** in Devices to copy a curve to another profile.

After reconnecting a DAC that identifies as a supported JA11, select your preset and choose **Apply to device**. Confirm **USER1**. Each explicit Apply sends all five bands in order and then the global gain, even when the stored values already match. The app reads back all six settings and the active slot. USB reconnection alone does not write a preset.

The connected JadeAudio JA11 on firmware response `02 14` has passed physical USB discovery, firmware validation and five-band EQ/preamp reads on Windows. Choose **Read EQ from DAC** to open its current settings in Studio. Devices shows the active Vocal, Classic, Bass, USER1 or EQ Off (bypass) slot. Selecting a slot explicitly requests the device change and checks its readback. Studio sends changes to USER1 as you edit the master gain, five band gains, frequency, Q and filter type. Each write is checked against a fresh hardware read. The JA11 gain scale is -12 to +12 dB in 0.1 dB steps. Handpicked and Official preset cards offer Apply to device, with a USER1 confirmation before writing. Devices also opens the manufacturer's online controls in an isolated window for model-specific options. Closing it returns USB control to Studio. Native adapters for other models await hardware verification.

The network indicator checks the public preset API on startup, on focus, periodically and after network changes. Click it to retry. Studio and Quick Control start with a crimson accent. Settings offers indigo, other swatches, and a custom color picker for each window.

The explicit **Protocol simulator** exercises real HID framing, probing, serialized requests, writes/readback, errors and disconnect cancellation. Generic HID, K17/K19 serial and BT11 codecs have fixtures. Legacy USB/Bluetooth and model-specific settings remain unavailable until the Windows transport and descriptor/probe are proven. DAC mute/volume stay disabled where no verified capability exists; they do not change Windows volume. Firmware checking retrieves metadata and never flashes a device.

See [adapter status](docs/audit/ADAPTER_STATUS.md), [acceptance matrix](docs/audit/ACCEPTANCE.md) and [live progress](docs/audit/PROGRESS.md).

## Public presets and device support

Handpicked searches public presets by name or author with or without a connected DAC. Cached results are labeled when offline. The status indicator verifies the public preset service using the same Windows proxy settings as search. Devices offers the latest catalogue firmware version, official firmware instructions or web updater, and the manufacturer's Windows driver download page. Firmware installation runs in the official tool under user control. Quick Control can open any local preset in Studio even without a DAC.

## Desktop workspaces

New Studio and Quick Control profiles open in a white theme with a crimson accent. Saved appearance preferences carry forward. Studio groups the editor into banks of five bands. Use the arrows next to Band controls or select a numbered point on the graph to reach another bank. Long views scroll with the mouse wheel, touchpad or keyboard inside the window.

Studio opens the attached JA11 curve automatically on a fresh editor. Drag numbered points to adjust frequency and gain, use the master fader for preamp, or revert to the profile you opened. Preset Library includes the nine original v1 factory profiles alongside the existing presets. Handpicked and Official support browsing, search, response previews, local downloads and cached pages.

In Quick Control, choose **Add preset** to name a copy of the Studio EQ or start with a flat five-band EQ. Open the preset name to browse your library. Personal presets have a **Delete** action with confirmation. Factory presets have **Hide** and can be restored under **Hidden**. Use **Clear list** to hide every current entry from Quick Control in one step. **Hidden** lets you bring back individual entries, and **Restore all** brings back the whole list. In Studio, **My presets only** filters the view. To remove a factory preset from both windows, use **Remove from library** in Studio or **Delete** beside it in Quick Control. Studio also offers **Remove all factory presets** and **Restore factory presets**. These choices persist on this PC and do not write to the DAC.

In **Settings**, use **Clear wallpaper** under the appearance you want to change. Quick Control follows Studio by default. Turn off **Use Studio appearance** to set or clear its own background.

Quick Control shows the five JA11 scenes, EQ switch and preamp. Open the preset picker to search compatible presets and preview the filter response. Choose **Apply to USER1** and confirm to write the preset. The flyout displays the applied preset after readback.

In Auto-EQ, select a measurement and target from the offline catalogue or import frequency/level pairs from CSV, TSV or TXT. Adjust shelf frequency, gain and Q, tilt, smoothing, treble multiplier, maximum slope and transition frequencies. Choose **Fit locally** to compare the measurement, shaped target, filter response and predicted equalized response. **Read EQ from DAC** adds the current JA11 filter response. Edit individual fitted bands, save the result to the library, open it in Studio or apply a compatible result to the connected device.

## Account and cloud

Local work needs no account. Optional login uses the actual FiiO client grant, server captcha, password/mobile grant and encrypted user-info endpoint. No fake captcha, SMS token or offline login token is generated.

Tokens stay in the main process, encrypted by Windows DPAPI through Electron safeStorage. Passwords are not persisted. Expired sessions preserve local presets. Account caches are isolated. Uncertain cloud mutations remain in the outbox for reconciliation rather than automatic retry. A real-account login and disposable cloud mutation test remain required for live acceptance.

## Sharing the app

Share the original release ZIP or installer. A used portable folder can contain presets, wallpapers, cloud cache and an encrypted login session under `data`. Keep that folder private. Windows protects the saved session with DPAPI under your Windows account. Use **Sign out** when sharing the same Windows login.

## Portable and installer

For 64-bit Windows on Intel or AMD, download the x64 installer or portable ZIP. Both packages run the 64-bit app. The portable ZIP includes the same offline Auto-EQ catalogue as the installer.

- Portable: extract the entire ZIP and run `FiiO Control.exe`. The `portable.json` marker selects adjacent `data`; read-only folders fall back to Windows user data, shown in Settings.
- NSIS: per-user install, selectable directory, Desktop and Start menu shortcuts. User data survives uninstall. Startup is opt-in.
- Closing Studio hides it to the tray. Choose **Exit** from the tray to quit.
- Quick Control and Studio share the current EQ. Select a local profile to switch immediately, or preview a library preset and choose Apply. An animated USB notification shows when a verified JA11 connects or disconnects.
- Quick Control follows the Studio appearance by default. Turn off **Use Studio appearance** in Settings to use its separate theme, wallpaper and accent.
- Close Quick Control with the upper-right **Close** button, **Esc**, or a second click on its tray icon. Inside a dialog, **Esc** dismisses the dialog first.
- Installers are unsigned unless the distributor supplies a signing certificate. Checksums identify artifacts; they are not publisher signatures.

Default `Control+Alt` shortcuts: `1`-`9` favorites, Left/Right previous/next, `E` EQ, Up/Down global gain, `Q` Quick Control, `S` Studio. Mute/volume remain capability-gated. Conflicts appear in Settings. Exclusive-mode game behavior requires an interactive test.

## Build and verification

Use Node.js 24 on Windows. Dependencies are exact-pinned in package-lock.json.

```powershell
npm ci
node node_modules/electron/install.js
npm run typecheck
npm test
npm run build
npm run test:smoke
npm run test:visual
npm run build:all
node scripts/verify-release.mjs
```

Restricted environments can set `npm_config_cache` and `electron_config_cache` to writable paths under `build`. Packaging uses a workspace builder cache, verifies official runtime SHA-256 and PE machine types, and creates the Windows x64 portable ZIP and NSIS installer from one staging manifest. Outputs and hashes are in `dist/release-manifest.json` and `dist/SHA256SUMS.txt`. Publishing and signing are not automatic.

Snapshot maintenance requires Python 3 and `requests`:

```powershell
python scripts/snapshot-curves.py
node scripts/pack-curves.mjs
```

Downloads resume from validated details. Packing rejects missing/mismatched records. Runtime loads selected compressed shards to bound memory use. `scripts/optimizer-reference.py` captures an official server comparison fixture.

## Architecture and attribution

`app/domain` contains schemas/DSP/formats; `app/hardware` owns pure codecs, sessions and simulator; `app/cloud` separates official clients; `app/desktop` owns persistence/commands/windows/validated IPC; `app/ui` contains clean Vue source. Every renderer retains sandbox, context isolation and web security with Node integration disabled. No privileged remote HTML or generic HTTP proxy is loaded.

Legacy source remains on `backup/legacy-local-9a6b421`. Packages exclude legacy web code, APK, decompiler output, account data and audit tools. See [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
