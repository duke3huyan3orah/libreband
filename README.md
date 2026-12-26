# LibreBand

An open-source, screenless health band you build and own. No subscription, no account, no cloud: readings go from the band to your browser and stay there.

![Exploded view](enclosure/preview/exploded.png)

> **Status: rev A, not yet built.** The design passes KiCad's electrical and design-rule checks, and the health algorithms pass tests on simulated signals. Nobody has assembled a board or worn one yet. Expect to debug a first prototype. Start with the [development-kit test](docs/DEVKIT.md) before ordering boards.

**Try the app now:** https://duke3huyan3orah.github.io/libreband/ and choose *Try demo data*.

## What it tracks

| | How |
|---|---|
| Heart rate, all day | Green light at 50 samples/s, with arm-motion cancellation |
| Heart rate variability, resting heart rate | Beat-to-beat timing while you are still |
| Breathing rate | From the way breathing shifts beat timing |
| Blood oxygen | Red and infrared, every 10 minutes at rest. **Uncalibrated** |
| Skin temperature | TMP117, a ±0.1 °C sensor |
| Sleep, naps, estimated stages, need, debt, consistency | Movement and heart rate |
| Recovery, strain, stress, zones, workouts, calories, VO₂ max | Open formulas in [analytics.mjs](app/js/analytics.mjs) |
| Unusual readings | Flags changes from your own 30-day baseline |
| Vibration alarm | On the band, works without the phone |

## Compared with WHOOP 5.0

| | LibreBand rev A | WHOOP 5.0 |
|---|---|---|
| Subscription | None | Required |
| Your raw data | Yours, CSV export, runs offline | Held in WHOOP's cloud |
| Works with other apps | Standard Bluetooth heart rate | Yes, heart rate broadcast |
| Optical sampling | 50 per second | 26 per second |
| Size | 37.8 × 24.8 × 11.8 mm, plus strap loops | 34.7 × 24 × 10.6 mm |
| Battery | Estimated 1 to 2 weeks, **not measured** | 14+ days |
| Water | **Not waterproof** | Waterproof |
| Accuracy | **Not validated on people** | Validated and tuned on large datasets |
| iPhone | Through the third-party Bluefy browser | Native app |

It wins on ownership, cost over time and openness. It does not beat WHOOP on accuracy, sealing or polish today. ECG and blood pressure (WHOOP MG only) are not included.

## Repository

| Folder | Contents |
|---|---|
| [hardware](hardware) | KiCad schematic and PCB, [schematic PDF](hardware/schematic.pdf), [Gerbers](hardware/fabrication/gerbers), [parts list](hardware/fabrication/bom.csv), placement file |
| [enclosure](enclosure) | Printable [base](enclosure/stl/base.stl) and [lid](enclosure/stl/lid.stl), with the parametric source |
| [firmware](firmware) | Zephyr firmware and portable health algorithms |
| [app](app) | Web app: Bluetooth sync, analytics, charts |
| [docs](docs) | [Development-kit test](docs/DEVKIT.md), [ordering](docs/ORDER.md), [build guide](docs/BUILD.md), [Bluetooth protocol](docs/PROTOCOL.md) |

## Run the checks

```sh
node hardware/gen/check.mjs                      # board: clearances, connectivity, schematic match
node --test hardware/gen/check.test.mjs          # proves the checker catches planted faults
cd enclosure && npm install && npm run build     # case: fit against every component
sh firmware/tests/run.sh                         # algorithms and flash log (needs a C compiler)
node --test app/tests/app.test.mjs               # analytics and protocol
node app/serve.mjs                               # app at http://localhost:8080
```

`node hardware/gen/build.mjs` regenerates the board from [design.mjs](hardware/gen/design.mjs), and overwrites edits made in KiCad.

## Not a medical device

LibreBand gives wellness estimates. Do not use it to diagnose, treat or rule out anything.

## Licence

Hardware and enclosure: CERN-OHL-S-2.0. Software: Apache-2.0. Not affiliated with WHOOP, whose name is a trademark of its owner and is used here only for comparison. No WHOOP design files or code were used.
