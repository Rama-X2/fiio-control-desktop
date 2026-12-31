![FiiO Control Desktop | Parametric EQ for Windows. The red curve shows the Rock & Metal Punch preset.](docs/readme/hero.png)

<p align="center">
  <strong>Tune your JadeAudio JA11 in Studio. Switch profiles from the Windows tray.</strong><br>
  FiiO Control Desktop is an independent project by <a href="https://github.com/Rama-X2">Rama Armytha</a>.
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

<p align="center">
  <a href="#getting-started">Quick start</a> &nbsp; · &nbsp;
  <a href="#quick-control">Tray</a> &nbsp; · &nbsp;
  <a href="#offline-auto-eq">Auto-EQ</a> &nbsp; · &nbsp;
  <a href="#device-support">Devices</a> &nbsp; · &nbsp;
  <a href="#development">Development</a> &nbsp; · &nbsp;
  <a href="docs/releases/v2.3.7.md">Release notes</a>
</p>

<a href="docs/readme/studio.png"><img src="docs/readme/studio.png" alt="Studio in dark mode with five editable filters, the combined EQ response and global gain"></a>

## Getting started

You can edit presets and fit headphone targets offline without an account or DAC. To hear changes through the app, connect a [supported USB DAC](#device-support). Editing a preset on its own leaves Windows audio unchanged.

1. **Install or unpack.** Run the [Windows x64 installer](https://github.com/Rama-X2/fiio-control-desktop/releases/tag/v2.3.7) or extract the complete portable ZIP to a writable folder and launch `FiiO Control.exe`.
2. **Recreate the banner.** Open **Preset library**, find **Rock & Metal Punch** and choose **Open in editor**. The five dots on the banner mark the filter frequencies on the combined curve.
3. **Try a small edit.** Set the gain on band 3 from **-1.5 dB** to **0 dB** at **1 kHz**. Watch the dip in the middle shrink. Drag a point to change its frequency and gain. Increase **Q** to narrow a peak.
4. **Check the preamp.** **Calculate safe preamp** looks at the peaks of all active filters together. Choose **Save preset** to keep a personal copy of the factory preset.

<details>
<summary><strong>Why does the original preset suggest a preamp of -5.6 dB?</strong></summary>

The preset starts at **-1.5 dB** of global gain. Its bass shelf and nearby peak overlap. Studio checks the combined boost at 8,192 logarithmically spaced frequencies and at every band frequency. It leaves 1 dB of extra headroom by default and rounds the attenuation up to the next tenth of a decibel.

On the unedited [Rock &amp; Metal Punch preset](presets/presets_index.json), that calculation gives **-5.6 dB**. If you already set a lower preamp, Studio keeps it. See the [filter and preamp calculations](app/domain/biquad.ts).

</details>

## Quick Control

Click the tray icon or press <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>Q</kbd> to see the current curve while Studio stays in the background.

<p align="center">
  <a href="docs/readme/quick-control.png"><img src="docs/readme/quick-control.png" width="356" alt="Quick Control in light mode showing Rock &amp; Metal Punch, its preamp and five local profiles"></a>
</p>

Select the preset name to browse your library, choose **Add preset** to start a copy, or click **Edit in Studio** for fine adjustments. On a connected JA11, choosing a local profile immediately sends it to the device.

<details>
<summary><strong>Keyboard shortcuts and tray behavior</strong></summary>

Hold <kbd>Ctrl</kbd> + <kbd>Alt</kbd> and press one of the keys below. Change the shortcuts in **Settings**.

| Key | Action |
| --- | --- |
| `Q` / `S` | Open Quick Control / Studio |
| `1` to `9` | Recall a favorite |
| `Left` / `Right` | Previous / next preset |
| `E` | Toggle EQ on a supported device |
| `Up` / `Down` | Adjust the device preamp |

Press **Esc** to dismiss Quick Control. Closing Studio hides it in the tray. To quit the app, choose **Exit** from the tray menu.

</details>

## Offline Auto-EQ

Pick a headphone measurement and a target curve. **Fit locally** calculates a set of filters on your PC. You can start with the bundled **4,544 measurements** and **4,578 targets**, or import frequency and level pairs from CSV, TSV or TXT.

<a href="docs/readme/auto-eq.png"><img src="docs/readme/auto-eq.png" alt="Auto-EQ comparing the measured FiiO FH3, the target, the fitted filters and their predicted result"></a>

### Try the FiiO FH3 example

Select **FiiO FH3 / HypetheSonics** as the measurement and **AutoEq in-ear** as the target. Set **5 bands**, a **12 dB** boost limit and **1 dB** of headroom, then click **Fit locally**.

In this example, the root mean square error fell from **4.50 dB to 1.13 dB**. A smaller number means the predicted response follows the chosen target more closely. Your preferred sound may differ. Choose **Open in editor** to adjust individual filters in Studio.

## Device support

| Device | Native control in v2.3.7 |
| --- | --- |
| **JadeAudio JA11** | USB detection, five-band EQ, preamp, scene selection and readback. [Hardware notes](docs/audit/JA11.md) |
| **FiiO BTR17** | Unavailable in this release. A contributor reported ten-band readback on a modified build. Follow [issue #3](https://github.com/Rama-X2/fiio-control-desktop/issues/3) for native support. |
| **FiiO UTWS17** | Requested in [issue #1](https://github.com/Rama-X2/fiio-control-desktop/issues/1). Native control is unavailable in this release. |
| **Other models** | A catalogue entry alone does not establish USB compatibility. Check the [adapter status](docs/audit/ADAPTER_STATUS.md). |

<a href="docs/readme/devices.png"><img src="docs/readme/devices.png" alt="Devices in light mode with local profiles, JA11 controls and the device catalogue"></a>

### Five profiles on your PC, one slot on the JA11

Studio and Quick Control share **USER1 through USER5** on your PC. Selecting any of them sends its settings to the JA11's **USER1** slot. On first use, the app preserves the existing USER1 curve. Unused profiles 2 through 5 start flat at 0 dB.

- **Inspect the DAC.** On connection, the app reads the active scene, preamp and filters. Reconnecting alone leaves the device unchanged. Use **Read EQ from DAC** to check again.
- **Compare two tunings.** In **Devices**, use **Copy Studio EQ to** to save a second version. Edit that profile in Studio, then switch between the two in Quick Control. Studio saves valid profile edits locally and previews them on a connected JA11.
- **Apply a library preset.** Choose **Apply to device** and confirm USER1. The app sends all five bands and the preamp, then reads back those values and the active slot before reporting success.

For model-specific options, open **Devices > FiiO Web controls**. Close the web window to return USB control to Studio.

## Library and settings

Select a screenshot to inspect it at full size.

<table>
  <tr>
    <td width="50%" valign="top"><a href="docs/readme/library.png"><img src="docs/readme/library.png" alt="Light theme preset library with response previews"></a><br><strong>Preset library</strong><br>Compare curves, mark favorites and save a personal version of a factory preset.</td>
    <td width="50%" valign="top"><a href="docs/readme/settings.png"><img src="docs/readme/settings.png" alt="Dark theme settings and accent options"></a><br><strong>Settings</strong><br>Choose English or Bahasa Indonesia. Give Quick Control its own accent and wallpaper.</td>
  </tr>
</table>

### Presets and personal data

| Task | Where to go |
| --- | --- |
| Exchange presets | In **Studio**, import or export FiiO JSON, Equalizer APO, Peace, Wavelet GraphicEQ or Squiglink data. Fitting a sampled response produces an approximation. |
| Find public presets | Browse **Handpicked** or **Official** online. Save a local copy to use offline. Cached results are labeled. Sign-in requires FiiO services. |
| Tidy the library | Use **My presets only** to show personal copies. **Hide** in Quick Control keeps the preset in your library. Restore it from **Hidden**. |
| Share the portable app | Send the [original ZIP](https://github.com/Rama-X2/fiio-control-desktop/releases/tag/v2.3.7). A used `data/` folder may contain presets, wallpaper, cached data and an encrypted login session. |

<details>
<summary><strong>Troubleshooting</strong></summary>

**My preset is visible, but the sound hasn't changed.** Check the device status in **Devices**. Saving a library copy only stores the file. On a supported JA11, use **Apply to device**, confirm USER1 and check **Read EQ from DAC**. Make sure Windows is playing through that DAC.

**The device is listed but Studio cannot control it.** Close FiiO Web controls, reconnect over USB and check the [model and firmware notes](docs/audit/ADAPTER_STATUS.md). The FiiO online indicator shows whether the preset service is reachable. USB status is separate.

**My portable data is missing.** Look in **Settings** for the active data location. If the extracted folder is read-only, the app falls back to the Windows user data folder.

</details>

## Development

Studio and Quick Control are two **Vue 3** views of the same EQ state. The **Electron** main process routes commands, persists presets and sends device requests to a separate WebHID window. The app uses **TypeScript** throughout these layers.

![Studio and Quick Control communicate through Electron with a local Auto-EQ worker, preset storage and a WebHID host that reads back the JA11 settings.](docs/readme/architecture.svg)

| Follow a change | Source and tests |
| --- | --- |
| Drag a point | [Studio](app/ui/App.vue) updates the [response plot](app/ui/ResponsePlot.vue). The [DSP code](app/domain/biquad.ts) combines seven types of biquad filters. [DSP tests](tests/dsp.test.ts) |
| Fit a target | The [curve loader](app/desktop/curves.ts) starts a [worker](app/desktop/optimizer-worker.ts) so the [optimizer](app/domain/optimizer.ts) can search for a fit without blocking the editor. |
| Switch profiles | [Quick Control](app/ui/QuickControl.vue) sends a command to the [dispatcher](app/desktop/dispatcher.ts). The [repository](app/desktop/repository.ts) stores local state. [Persistence tests](tests/persistence.test.ts) |
| Disconnect a DAC | The [USB session](app/hardware/session.ts) handles one request at a time and cancels pending work on disconnect. A stale reply cannot confirm a later edit. [Session tests](tests/session.test.ts) |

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

[Report a device](https://github.com/Rama-X2/fiio-control-desktop/issues/new) with the model, firmware, Windows version, connection mode and the steps you tried. Remove serial numbers and account details from logs.

For a new device, start with detection and readback. A useful first pull request includes a [registry](app/hardware/registry.ts) entry, a sample response and a test that decodes it. Describe what you verified on physical hardware and what you tested with the [simulator](app/hardware/simulator.ts). Keep writes and preset saving separate until readback is reliable.

---

<p align="center">
  Developed and maintained by <a href="https://github.com/Rama-X2"><strong>Rama Armytha (Rama-X2)</strong></a><br>
  <a href="LICENSE">GPL-3.0-or-later</a> &nbsp; · &nbsp; <a href="THIRD_PARTY_NOTICES.txt">Third-party notices</a> &nbsp; · &nbsp; <a href="#getting-started">Back to quick start</a>
</p>

FiiO Control Desktop is an independent community project. FiiO does not sponsor or endorse it. FiiO and JadeAudio trademarks belong to their respective owners.


