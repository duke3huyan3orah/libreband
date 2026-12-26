<p align="center">
  <a href="https://duke3huyan3orah.github.io/libreband/?demo"><img src="docs/images/banner.png" alt="LibreBand: the health band you actually own. Exploded view of the band beside its app."></a>
</p>

<p align="center">
  <a href="https://github.com/duke3huyan3orah/libreband/actions/workflows/hardware.yml"><img src="https://github.com/duke3huyan3orah/libreband/actions/workflows/hardware.yml/badge.svg" alt="Hardware checks"></a>
  <a href="https://github.com/duke3huyan3orah/libreband/actions/workflows/firmware.yml"><img src="https://github.com/duke3huyan3orah/libreband/actions/workflows/firmware.yml/badge.svg" alt="Firmware build"></a>
  <a href="https://github.com/duke3huyan3orah/libreband/actions/workflows/app.yml"><img src="https://github.com/duke3huyan3orah/libreband/actions/workflows/app.yml/badge.svg" alt="App tests"></a>
</p>

<h3 align="center">
  <a href="https://duke3huyan3orah.github.io/libreband/?demo">Try the live demo</a> ·
  <a href="docs/DEVKIT.md">Test it on a dev kit</a> ·
  <a href="docs/BUILD.md">Build one</a> ·
  <a href="CONTRIBUTING.md">Help out</a>
</h3>

LibreBand is a screenless band that tracks heart rate, sleep, recovery and strain, like the WHOOP 5.0. The difference: you can build it, repair it, change it, and read every formula behind your scores. Your readings go straight from the band to your browser and stay there.

> [!IMPORTANT]
> **Rev A is a complete design that nobody has built yet.** The board passes KiCad's checks, the firmware compiles and the algorithms pass tests on simulated signals. No one has worn it. [Be the first to test it](docs/DEVKIT.md), using shop-bought boards and no custom PCB.

## See it

<p align="center"><a href="https://duke3huyan3orah.github.io/libreband/?demo"><img src="docs/images/demo.gif" width="800" alt="The app in use: today's scores, a heart rate chart, sleep stages and 30-day trends"></a></p>

| Today | Sleep | Trends |
|:---:|:---:|:---:|
| <img src="docs/images/app-today.png" width="250" alt="Today view: recovery, strain and sleep scores"> | <img src="docs/images/app-sleep.png" width="250" alt="Sleep view: time asleep, efficiency and stages"> | <img src="docs/images/app-trends.png" width="250" alt="Trends view: 30 days of recovery and strain"> |

These use simulated data. [Open the same demo](https://duke3huyan3orah.github.io/libreband/?demo): nothing to install, no sign-up.

## What it tracks

- **Heart:** all-day heart rate, resting heart rate and heart rate variability, with arm motion cancelled out
- **Sleep:** duration, naps, estimated stages, need, debt and consistency
- **Recovery, strain and stress:** scored against your own baseline
- **Body:** breathing rate, skin temperature, blood oxygen (uncalibrated)
- **Activity:** steps, workouts, heart rate zones, calories and estimated VO₂ max
- **Alerts:** unusual readings, plus a silent vibration alarm

Every score comes from one readable file: [analytics.mjs](app/js/analytics.mjs).

## How it compares

| | LibreBand rev A | WHOOP 5.0 |
|---|---|---|
| Subscription | **None** | Required |
| Your data | **On your device, CSV export** | In WHOOP's cloud |
| Hardware, firmware and formulas | **Open** | Closed |
| Heart rate in other apps | Yes, standard Bluetooth | Yes |
| Size | 37.8 × 24.8 × 11.8 mm, plus strap loops | **34.7 × 24 × 10.6 mm** |
| Battery | Estimated 1 to 2 weeks, not measured | **14+ days** |
| Accuracy | Not yet tested on people | **Established product** |
| Water | Not waterproof | **Waterproof** |
| iPhone | Through the third-party Bluefy browser | **Native app** |

ECG and blood pressure, found on the WHOOP MG, are not included. WHOOP figures are from its public materials, December 2026.

## Inside

<img src="hardware/preview/pcb-top.svg" width="49%" alt="Top of the circuit board"> <img src="hardware/preview/pcb-bottom.svg" width="49%" alt="Bottom of the circuit board, which faces the skin">

| Job | Part |
|---|---|
| Processor and Bluetooth | Nordic nRF52840 (Raytac MDBT50Q) |
| Heart rate and blood oxygen | Analog Devices MAXM86161 |
| Motion | Bosch BMI270 |
| Skin temperature | TI TMP117, ±0.1 °C |
| Power | 200 mAh Li-po, USB-C charging |

34 × 21 mm, four layers. The board is [generated from code](hardware/gen/design.mjs), then checked by KiCad on every change.

## Start here

| I want to… | Go to |
|---|---|
| Look around the app | [Live demo](https://duke3huyan3orah.github.io/libreband/?demo) |
| Test the sensing on shop-bought boards | [Dev-kit guide](docs/DEVKIT.md) |
| Order the PCB | [Ordering guide](docs/ORDER.md) |
| Assemble and flash a band | [Build guide](docs/BUILD.md) |
| Read the circuit | [Schematic PDF](hardware/schematic.pdf), [KiCad files](hardware/kicad), [part sources](hardware/SOURCES.md) |
| Print the case | [Base](enclosure/stl/base.stl), [lid](enclosure/stl/lid.stl) |
| Write my own app | [Bluetooth protocol](docs/PROTOCOL.md) |

## Roadmap

- [x] Schematic, PCB, case, firmware and app
- [x] Heart sensor design checked against its datasheet
- [x] Firmware for a shop-bought development kit
- [ ] First heart rate from a real person
- [ ] First assembled rev A board
- [ ] Measured battery life
- [ ] Accuracy compared with a chest strap
- [ ] Sealed, water-resistant case

The next four need people with a soldering iron, a dev kit or a chest strap. **[Pick an open task](https://github.com/duke3huyan3orah/libreband/issues)**, or star the repo to follow the first build.

<details>
<summary><b>Run the checks yourself</b></summary>

```sh
node hardware/gen/check.mjs                      # board: clearances, connectivity, schematic match
node --test hardware/gen/check.test.mjs          # proves the checker catches planted faults
cd enclosure && npm install && npm run build     # case: fit against every component
sh firmware/tests/run.sh                         # algorithms, flash log, sensor data (needs a C compiler)
node --test app/tests/app.test.mjs               # analytics and protocol
node app/serve.mjs                               # app at http://localhost:8080
```

`node hardware/gen/build.mjs` regenerates the board, and overwrites edits made in KiCad.

</details>

## Not a medical device

LibreBand gives wellness estimates. Do not use it to diagnose, treat or rule out anything.

## Licence

Hardware and case: [CERN-OHL-S-2.0](LICENSES/CERN-OHL-S-2.0.txt). Software: [Apache-2.0](LICENSES/Apache-2.0.txt). Not affiliated with WHOOP, whose name is a trademark of its owner and is used here only for comparison. No WHOOP design files or code were used.
