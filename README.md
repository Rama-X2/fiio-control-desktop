<p align="center">
  <img src="assets/fiio_header_logo.png" width="284" alt="FiiO - Born for Music">
</p>

<p align="center">
  <strong>FiiO Control Desktop</strong><br>
  Tune your EQ in Studio. Switch profiles from the Windows system tray.<br>
  An independent project by <a href="https://github.com/Rama-X2">Rama Armytha</a>.
</p>

<p align="center">
  <a href="https://github.com/Rama-X2/fiio-control-desktop/releases/tag/v2.3.7"><img src="docs/readme/release.svg" alt="Release v2.3.7"></a>
  <a href="#getting-started"><img src="docs/readme/windows.svg" alt="Windows x64"></a>
  <a href="LICENSE"><img src="docs/readme/license.svg" alt="GPL-3.0 or later"></a>
</p>

<p align="center">
  <a href="https://github.com/Rama-X2/fiio-control-desktop/releases/download/v2.3.7/FiiO-Control-Setup-2.3.7-x64.exe"><img src="docs/readme/installer.svg" alt="Download the Windows x64 installer (.exe)"></a>
  <a href="https://github.com/Rama-X2/fiio-control-desktop/releases/download/v2.3.7/FiiO-Control-Portable-2.3.7-win-x64.zip"><img src="docs/readme/portable.svg" alt="Download the portable Windows x64 build (.zip)"></a>
</p>

![Studio in dark mode showing the five bands and combined response of the Rock & Metal Punch preset](docs/readme/studio.png)

<p align="center">
  <a href="#getting-started">Quick start</a> &nbsp; · &nbsp;
  <a href="#offline-auto-eq">Auto-EQ</a> &nbsp; · &nbsp;
  <a href="#device-support">Devices</a> &nbsp; · &nbsp;
  <a href="#development">Development</a> &nbsp; · &nbsp;
  <a href="docs/releases/v2.3.7.md">Release notes</a>
</p>

## Getting started

You can edit parametric EQ, compare curves and save presets offline without a DAC or an account. Connect a **JadeAudio JA11** over USB to hear your edits on the device.

1. Choose the **[installer or portable ZIP](https://github.com/Rama-X2/fiio-control-desktop/releases/tag/v2.3.7)** for Windows x64. For the portable edition, extract the entire archive to a writable folder and run `FiiO Control.exe`.
2. Open **Preset library**, find **Rock & Metal Punch** and choose **Open in editor** to try the setup shown above.
3. Drag a numbered point in **Studio** to change frequency and gain. Adjust Q to change the width of a peak. **Calculate safe preamp** estimates the headroom needed for the combined curve.
4. Choose **Save preset** to keep a copy in your library. Switching tabs preserves your draft. If an action would replace unsaved edits, you can save, discard or cancel.

### Quick Control

Press <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>Q</kbd> or click the tray icon to open Quick Control. You can check the current curve, browse presets and switch local profiles while Studio stays in the background.

<details>
<summary><strong>See Quick Control and keyboard shortcuts</strong></summary>

<p align="center">
  <img src="docs/readme/quick-control.png" width="360" alt="Quick Control in light mode showing the same preset and five local profiles">
</p>

Hold **Ctrl + Alt** with any key below. Customize the shortcuts in **Settings**.

| Key | Action |
| --- | --- |
| `Q` / `S` | Open Quick Control / Studio |
| `1` to `9` | Recall a favorite |
| `Left` / `Right` | Previous / next preset |
| `E` | Toggle EQ on a supported device |
| `Up` / `Down` | Adjust the device preamp |

Closing Studio hides it in the tray. Choose **Exit** from the tray menu to quit. In Settings, choose English or Bahasa Indonesia, set light or dark mode, or give Quick Control its own accent and wallpaper.

</details>

## Offline Auto-EQ

Choose from **4,544 measurements** and **4,578 targets**, or import a frequency response from CSV, TSV or TXT. Choose **Fit locally** to calculate filters on your PC. Compare the predicted response with the target, then open the result in Studio to adjust it by ear.

![Auto-EQ fitting the FiiO FH3 measurement to the AutoEq in-ear target with five filters](docs/readme/auto-eq.png)

**Try this example.** Select **FiiO FH3 / HypetheSonics** and **AutoEq in-ear**. With five bands, a 12 dB boost limit and 1 dB of headroom, the root mean square (RMS) error fell from **4.50 dB to 1.13 dB**. This number describes how closely the predicted curve follows the target.

<details>
<summary><strong>Preset formats, online services and portable data</strong></summary>

- **Exchange presets.** Studio supports FiiO and canonical JSON, Equalizer APO, Peace, Wavelet GraphicEQ and Squiglink response data. Fitting a sampled curve produces an approximation of the original response.
- **Browse online.** Search Handpicked presets by name or author, browse Official presets and save a local copy. Online searches and account sign-in require FiiO services. The app labels cached results when offline.
- **Keep your data private.** A used portable folder can contain presets, wallpaper, cached data and an encrypted session in `data/`. Share the original release archive. If the portable folder is read-only, check Settings for the active data location.
- **Manage local presets.** Editing a factory preset creates a personal copy. Use **My presets only** to filter the library. Hiding an item in Quick Control keeps it in the library.

</details>

## Device support

**JadeAudio JA11** has native five-band USB control. The app reads the active slot, preamp and filters on connection. Reconnecting alone does not write a preset. Use **Read EQ from DAC** to inspect the current device settings.

| Action | What happens |
| --- | --- |
| Choose USER1 through USER5 | The app recalls a profile stored on your PC and applies it to the JA11's single USER1 slot. |
| Edit a local profile | Studio saves valid edits on your PC and previews them on the connected JA11. |
| Apply a library preset | Confirm USER1 to write five bands and the preamp. The app reads back the settings and active slot before reporting success. |

The app preserves the existing USER1 curve on first use. Unused profiles USER2 through USER5 start flat at 0 dB. To keep a curve in another profile, open **Devices** and choose **Copy Studio EQ to**.

**Other models.** A device can appear in the catalogue before native controls are available. See the [adapter status](docs/audit/ADAPTER_STATUS.md) and [BTR17 discussion](https://github.com/Rama-X2/fiio-control-desktop/issues/3). For model-specific options, open **Devices > FiiO Web controls**. Close that window to return USB control to Studio.

## Development

The desktop app uses **Electron, Vue 3 and TypeScript**. Three parts of the implementation are useful starting points for contributors.

| Area | How it works |
| --- | --- |
| [EQ calculations](app/domain/biquad.ts) | Combines the frequency responses of active filters and calculates preamp headroom. |
| [Auto-EQ optimizer](app/domain/optimizer.ts) | Fits filters within gain and band limits in a [worker](app/desktop/optimizer-worker.ts) so the editor stays responsive. |
| [USB sessions](app/hardware/session.ts) | Sends one request at a time and cancels pending work on disconnect so a stale reply cannot confirm an edit on a reconnected device. |

<details>
<summary><strong>Build and test on Windows with Node.js 24</strong></summary>

```powershell
git clone https://github.com/Rama-X2/fiio-control-desktop.git
cd fiio-control-desktop
npm ci
node node_modules/electron/install.js
npm run typecheck
npm test
npm run build
npm start
```

After closing the app from the tray, run the desktop checks and package both Windows x64 editions.

```powershell
npm run test:smoke
npm run test:visual
npm run build:all
node scripts/verify-release.mjs
```

The build writes the installer, portable ZIP, manifest and checksums to `dist/`. See the [Windows workflow](.github/workflows/release.yml) and [test matrix](docs/audit/ACCEPTANCE.md).

To refresh the bundled curve data, install Python 3 and `requests`, run `python scripts/snapshot-curves.py`, then run `node scripts/pack-curves.mjs`.

</details>

### Contributing

Testing another DAC? [Open an issue](https://github.com/Rama-X2/fiio-control-desktop/issues/new) with the model, firmware, Windows version, connection mode and what you observed. Remove serial numbers and account details from logs. The [JA11 hardware notes](docs/audit/JA11.md) show how to document device responses.

For a new adapter, start with detection and readback. Include reproducible tests and describe which steps you verified on physical hardware.

---

Developed and maintained by **[Rama Armytha (Rama-X2)](https://github.com/Rama-X2)**. [GPL-3.0-or-later](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.txt)

FiiO Control Desktop is an independent community project. It is not affiliated with or endorsed by FiiO. FiiO and JadeAudio trademarks belong to their respective owners.
