# Adapter evidence and release boundary

JA11 firmware response `02 14` is verified for discovery and readback in 2.0.1. Studio can load the current five-band EQ and preamp. Version 2.1.3 adds confirmed USER1 band/preamp writes and scene selection on the same firmware. Native verification of other hardware profiles remains open. See [JA11 evidence](JA11.md).

| Family | Implemented and fixture-tested | Physical release gate |
| --- | --- | --- |
| Generic HID | CRC8, length/sequence/command/report validation, signed gain, seven filter types, serialized write/readback, cancellation and explicit simulator | Exact descriptor and firmware identity probe for each model/revision |
| K17/K19 serial | 57600 transport owner, stream parser, checksum, lifecycle frames, 31-band decoding, official frequency/gain/Q tables and explicit quantization result | Descriptor binding, response/ACK semantics, coordinated heartbeat and device readback trace |
| BT11/Air Link legacy | Separate feature framing, firmware/codecs builders, strict response parser | Mode-specific descriptor, feature response flags and hardware capture |
| BT11/Air Link modern HID | Generic framing kept separate from legacy feature codec | Confirm firmware/mode routing; no automatic fallback between families |
| KA11/KA13/legacy USB | Catalogue and evidence retained; Windows control driver/interface remains unverified | Native helper and per-model register routing cannot be enabled from Android device-type numbers |
| Bluetooth legacy | Explicit unsupported transport status | Proven GATT/vendor transport and OS pairing lifecycle |
| Firmware/rescue | Kept separate from audio control; no automatic flashing | Verified model, image integrity and recovery procedure |

The application does not replace an audio driver, auto-select the first serial
port, or grant write access from a product-name substring. Unknown registry fields
remain null. The protocol simulator is visibly labeled and cannot enroll a real
USB device. A user hardware test is required before promoting a physical model to
supported. Unsupported settings are not substituted with fake successful values.

Static provenance: audited portable `index-B2F-4JxN.js` functions `ut`, `Yte`,
`Xte`, `Ks`, `lX`, `xBe`, `xn`, `el`; APK controller references and source hashes
are recorded in REPORT.md and provenance.json. K17 table values are extracted
without loading the original Vue application.

## DSP and format boundary

The local solver uses constrained coordinate optimization of RBJ biquads. Fitting
is approximate and displays RMS error. It is not represented as bit-identical to
the official server optimizer. The checked-in official fixture covers one real
measurement/target pair; additional device/headphone comparisons remain useful.

Peace supports peak, Q-based low/high shelf, low/high pass, band pass and all pass.
Multichannel configurations, notch, slope/corner variants and unsupported APO
directives fail explicitly. Squiglink uses its APO export or actual frequency/level
data; an arbitrary website URL is not treated as a curve. Wavelet/GraphicEQ is
sampled response data and requires an explicitly labeled approximate fit.

Formula reference: https://www.w3.org/TR/audio-eq-cookbook/
Peace filter IDs: https://sourceforge.net/p/peace-equalizer-apo-extension/tickets/154/
AutoEQ output convention: https://github.com/jaakkopasanen/AutoEq/blob/master/autoeq/frequency_response.py

## 2.1.0 JA11 slot evidence

The attached JA11 returned USER1 through a read-only USB transaction. Studio also read its preamp and five bands. The slot selector requires explicit input and matching readback. Physical slot changes await user hardware testing. See [JA11](JA11.md).
