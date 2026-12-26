# Try it on a development kit first

This runs the real band firmware on shop-bought boards. No custom PCB, no fine soldering, no battery. It is the cheapest way to find out whether heart rate works on **you** before paying for boards.

## Buy

| Part | Why |
|---|---|
| Nordic **nRF52840 DK** (PCA10056) | Same chip as the band, with a built-in programmer |
| MikroE **Heart Rate 2 Click**, MIKROE-4037 | Same optical sensor, MAXM86161. If it is gone, Heart Rate 14 Click (MIKROE-7001) carries the newer MAXM86161A. Check its pinout, which was not reviewed here |
| SparkFun **BMI270 Qwiic**, SEN-22397 | Same motion sensor, address 0x68 |
| SparkFun **TMP117 Qwiic**, SEN-15805 | Same temperature sensor, address 0x48 |
| Qwiic to jumper-pin cable, one Qwiic cable, female and male jumper wires, two micro-USB data cables | Wiring |

## Wire

Unplug everything first. The sensors share two signal wires.

| DK pin | Heart Rate 2 Click | Qwiic boards |
|---|---|---|
| P0.26 (SDA) | SDA | Blue |
| P0.27 (SCL) | SCL | Yellow |
| VDD | 3.3V | Red |
| 5V | 5V | not connected |
| GND | GND | Black |

Leave the click board's JP1 jumper at 3.3 V (left, the default). Never connect the DK's 5V pin to a Qwiic board.

## Load the firmware

Use [devkit.hex](../firmware/prebuilt/devkit.hex). With the DK's programming USB port connected:

```sh
nrfjprog --program devkit.hex --chiperase --verify --reset
```

LED1 stands in for the vibration motor. **One blink** means the optical and motion sensors both answered. **Three** means one did not: recheck the wiring.

## Test

Open the [app](https://duke3huyan3orah.github.io/libreband/) in Chrome or Edge on Android or a computer.

1. Plug the second USB cable into the DK's **nRF USB** port. The firmware treats this as "on the charger", which allows pairing.
2. Choose **Band**, then **Connect band**.
3. Rest a fingertip on the optical sensor, lightly and still, then tape it to your wrist with dark tape round the edges to keep light out.

| Test | Pass |
|---|---|
| Heart rate at rest, 5 minutes, against a chest strap or a pulse counted for 60 s | Within 3 bpm |
| After climbing stairs | Follows the rise and fall, within 5 bpm |
| Sensor face down on the table | No heart rate shown |
| Left running for an hour, then **Sync now** | One record per minute, no gaps |
| Temperature sensor held against skin | Rises towards 30 to 35 °C and settles |
| Blood oxygen, 20 minutes still | A steady value. It is uncalibrated, so judge steadiness, not the number |

**Order boards only if the first four pass.** If heart rate is absent or jumpy, the likely places are the "worn" threshold and the LED gain in `firmware/src/main.c`. They were set without hardware.

This does not test the band's antenna, charger, 1.8 V supply, battery life, case or optical window. The battery reading is meaningless on the DK.
