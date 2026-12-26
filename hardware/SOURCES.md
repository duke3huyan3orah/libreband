# Where the hardware facts came from

| Part | Source | What was checked |
|---|---|---|
| MDBT50Q-1MV2 | Raytac spec, version K | Pin table, pad drawing, antenna keep-out, reference circuits, internal inductor |
| MAXM86161 | Datasheet 19-100523 Rev 1, land pattern 90-100106 Rev A | Pins, pads, bypassing, every register the firmware writes, FIFO format |
| BMI270 | Bosch BST-BMI270-DS000-08 | Pin table, land pattern, I²C wiring, bypass capacitors |
| TMP117 | TI SNOSD82D | Pin table, DRV0006B land pattern (no thermal pad, for better skin contact accuracy) |
| MCP73832 | Microchip MCP73831 family datasheet | Pinout, charge-current resistor |
| USBLC6-2SC6, DMG2302UK | ST and Diodes Inc. datasheets | Pinout |
| USB-C, SOT-23-5 | KiCad footprint library | Pad geometry |
| BAT54WS | Pin 1 = cathode, by KiCad's convention | Check polarity in the assembler's preview |

## MAXM86161 review, 2026-12-26

The first design relied on other projects because the maker's site was unreachable. It has since been compared with the maker's own documents, read through the Internet Archive.

| Item | Result |
|---|---|
| Pin numbers and names, N.C. pins left open | Correct |
| `LDO_EN` pulled up to the battery | Correct: rated to 6 V, high above 1.1 V |
| 10 µF on VLED, 1 µF on VREF and VLDO | Correct |
| I²C address 0x62, part ID 0x36 | Correct |
| Sample rate, pulse width, range, settling, LED order | Correct |
| Pads | **Fixed**: 0.66 × 0.40 mm at 1.90 mm, was 0.74 × 0.45 at 1.89 |
| Photodiode bias (0x15) | **Fixed**: 0x01. The 0x40 used by open-source drivers sets no valid bias |
| Single-channel bit (0x0D) | **Fixed**: now set, as the datasheet asks |
| FIFO reading | **Improved**: uses the sensor's tags, so red and infrared cannot swap |

MAXM86161**A** has the same package, land pattern, pins, address, ID and register layout, so either version should work.

## Still to measure on a prototype

- The BMI270 needs at least 1.71 V and the board supplies 1.8 V.
- The green LED needs roughly 3 V and the sensor's supply is specified from 3.0 V. Check readings with a nearly empty battery.
