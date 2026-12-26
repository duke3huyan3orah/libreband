# Where the hardware facts came from

| Part | Source | What was read |
|---|---|---|
| MDBT50Q-1MV2 | Raytac spec, version K | Pin table, pad drawing, antenna keep-out, reference circuits |
| BMI270 | Bosch BST-BMI270-DS000-08 | Pin table, land pattern, I²C wiring, bypass capacitors |
| TMP117 | TI SNOSD82D | Pin table, DRV0006B land pattern (no thermal pad, for better skin contact accuracy) |
| MCP73832 | Microchip MCP73831 family datasheet | Pinout, charge-current resistor |
| USB-C, SOT-23-5 | KiCad footprint library | Pad geometry |
| **MAXM86161** | **Secondary sources only** | See below |
| USBLC6-2SC6, DMG2302UK, BAT54WS | Standard package pinouts, **from general knowledge** | Confirm against the datasheets |

## Check these before ordering

Analog Devices' site could not be reached while this was designed, so the MAXM86161 details come from others' work:

- Pin names: a parts database and the schematic of an MIT-licensed smartwatch design. They agree.
- Pad geometry (0.6 mm pitch, 0.74 × 0.45 mm pads): that project's component library.
- Registers: two open-source drivers. They agree, but may share an ancestor.

Compare with the [datasheet](https://www.analog.com/en/products/maxm86161.html):

1. Land pattern and pin 1 position, viewed from the correct side.
2. `LDO_EN` tied to the battery through 10 kΩ (R8).
3. Bypass values: 10 µF on VLED, 1 µF on VREF, 1 µF on VLDO.
4. Register settings in [ppg.c](../firmware/src/ppg.c): integration time, LED range, settling, FIFO.

Also note that the BMI270 needs at least 1.71 V and the board supplies 1.8 V. Measure it on the first prototype.
