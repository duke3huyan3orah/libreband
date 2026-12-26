# Helping with LibreBand

Real-world results are what the project lacks most. You do not need to write code to help.

| You have | You could |
|---|---|
| A dev kit and a chest strap | Run the [dev-kit test](docs/DEVKIT.md) and post what you see, good or bad |
| PCB experience | Review the [schematic](hardware/schematic.pdf) and layout before anyone orders |
| A 3D printer | Print the case and report fit, strap comfort and light leaks |
| JavaScript | Improve the [app](app). It has no dependencies and no build step |
| C or signal processing | Improve the [algorithms](firmware/algo). They run and test on a PC |

## Changes

1. For anything large, open an issue first.
2. Make the change on a branch and run the matching checks from the [README](README.md#start-here).
3. Open a pull request saying what changed and how you tested it. The matching checks run by themselves: KiCad for the board, the build and tests for firmware, and the tests for the app.

- **Board:** edit `hardware/gen/design.mjs`, then run `node hardware/gen/build.mjs`. Edits made only in KiCad are overwritten.
- **Accuracy:** say what you compared against and for how long. One person's result is useful when it is labelled as such.
- **Claims:** if it was not measured, the docs should say so.

## Privacy

Health data is personal. Do not post raw recordings of anyone else, and think before posting your own: exported CSV files show when you sleep.

## Safety

This project involves lithium cells worn on the body. If you find anything that could burn, shock or injure someone, open an issue with **Safety** in the title.

Contributions use the project's licences: CERN-OHL-S-2.0 for hardware, Apache-2.0 for software. Be kind and assume good faith.
