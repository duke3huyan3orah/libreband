# Build guide

You need soldering experience for the battery and motor wires. Have the board factory-assembled: the optical sensor, motion sensor and radio module have pads underneath.

## Before you order

1. Work through [the MAXM86161 checks](../hardware/SOURCES.md#check-these-before-ordering). A wrong assumption there means boards without heart rate.
2. Open the KiCad project and look it over, or ask someone who designs boards to.
3. Order the smallest quantity, usually five boards with two assembled.

## Order

**Board:** upload `hardware/fabrication/gerbers` (zipped). Choose 4 layers, 0.8 mm thick, ENIG finish, 0.2 mm minimum hole, 0.45 mm via. Tracks are at least 0.15 mm and gaps at least 0.12 mm.

**Assembly:** both sides, with `bom.csv` and `placement.csv`. In the preview, check pin 1 and rotation of every chip, especially the two on the bottom. Assemblers use differing rotation conventions.

**Also buy:**

- Li-po cell, 502025 size (5 × 20 × 25 mm), about 200 mAh, **with a built-in protection circuit** and rated for 100 mA charging.
- 8 mm coin vibration motor, 2.7 mm thick, 3 V.
- Clear window, about 6 × 7.4 × 0.5 mm, acrylic or polycarbonate.
- 20 mm elastic or hook-and-loop strap.
- SWD programmer: a J-Link, an nRF52840 DK, or any CMSIS-DAP probe.

## Battery safety

A damaged lithium cell can burn. Use only a protected cell, check polarity with a meter before soldering, never short the leads, and solder quickly. Do not charge unattended until the prototype has proved itself, and stop if anything gets warm. The board does not measure cell temperature. **Take the band off to charge it.**

## Bring-up, before fitting the battery

1. Check for shorts from BATT+ to BATT- and from VDD to GND.
2. Feed 3.8 V into BATT+ and BATT- from a bench supply limited to 50 mA.
3. VDD should read about 1.8 V. Stop if it does not.
4. Connect the programmer to SWDIO, SWCLK, GND and VDD (as its 1.8 V reference; do not power the board from it).

## Flash

Download `zephyr.hex` from the latest successful *firmware* run under the repository's Actions tab, then:

```sh
nrfjprog --program zephyr.hex --chiperase --verify --reset
```

One buzz means both sensors answered. Three means the optical or motion sensor did not. Five means the storage failed.

To build it yourself, install Zephyr's tools, then from the repository root:

```sh
west init -l firmware && west update && west build -b libreband firmware
```

## Assemble

1. Print `base.stl` and `lid.stl` at 0.12 mm layers in **opaque black** PETG or ASA. Light leaking through the case spoils readings.
2. Glue the clear window into the recess on the skin side. Keep glue off the optical path.
3. Fill the round hole with thermally conductive, electrically insulating epoxy, flush with the case. It carries skin heat to the sensor.
4. Seat the board, solder the motor and battery, then lay the battery over the radio side.
5. Test everything, then glue on the lid. The case is splash-resistant at best. Do not swim or shower with it.

Use skin-safe materials against the skin, and stop wearing it if you see irritation.

## First use

1. Put the band on its charger. New phones can pair only while it is charging.
2. Open the [app](https://duke3huyan3orah.github.io/libreband/) in Chrome or Edge on Android or a computer. On iPhone, use Bluefy.
3. Choose **Band**, then **Connect band**. This also sets the clock.
4. Wear it snugly, a finger's width above the wrist bone.

Recovery appears after four nights. The band stores about 17 days, so sync at least every two weeks.

## Check it against something you trust

Compare heart rate with a chest strap at rest, walking and running. Treat blood oxygen as a trend only: calibrate the line in `lb_spo2()` against a reference oximeter before believing the number.
