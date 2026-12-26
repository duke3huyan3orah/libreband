# Ordering the PCB from JLCPCB

Do the [development-kit test](DEVKIT.md) first. Other assemblers work too: use the Gerbers with `bom.csv` and `placement.csv`.

## Files

| Upload | File |
|---|---|
| Board | [libreband-gerbers.zip](../hardware/fabrication/libreband-gerbers.zip) |
| BOM | [jlcpcb-bom.csv](../hardware/fabrication/jlcpcb-bom.csv) |
| CPL (placement) | [placement.csv](../hardware/fabrication/placement.csv) |

## Two parts to secure first

Stock checked 2026-12-26. Do not pay for boards until you have both.

| Part | Status | What to do |
|---|---|---|
| Radio module MDBT50Q-1MV2 (C5118826) | **None in stock** | Pre-order it through JLCPCB's parts service, or buy from a distributor and have it consigned. Only the **-1MV2** (chip antenna) version suits this layout |
| Optical sensor MAXM86161EFD+ (C1530834) | 21 in stock, about $23 each | Buy early. **MAXM86161AEFD+** is a documented drop-in: same pins, pads, address, ID and registers |

Everything else had plenty of stock. Keep L1 as the exact part listed (C76798). Many 10 µH 0603 inductors, including JLCPCB's basic part, are rated for only a few milliamps and would fail here.

## Board options

| Option | Value |
|---|---|
| Layers, size | 4, 34 × 21 mm |
| Thickness | **0.8 mm**, the case depends on it |
| Finish | ENIG |
| Copper | 1 oz outer, 0.5 oz inner |
| Min hole / via | 0.2 mm / 0.45 mm |
| Via covering | Tented |
| Quantity | 5, the usual minimum |

## Assembly options

- **Standard** assembly, **both sides**, 2 boards. JLCPCB's site lists double-sided placement under Standard only.
- Standard assembly has a 70 × 70 mm minimum, so accept their added rails or panel. Ask them to keep rails and breakaway tabs **off the antenna end** (left edge, by U1) and clear of the USB connector.
- Tick **Confirm parts placement**, so they send the placement for your approval.
- If asked: the optical sensor must not be washed or coated, and its window must stay clean.

## Check the placement preview

Rotations follow KiCad's convention and JLCPCB's parts often differ, so expect to turn some. Compare with [the top](../hardware/preview/pcb-top.svg) and [bottom](../hardware/preview/pcb-bottom.svg) views.

| Part | Must be true |
|---|---|
| U1 radio | Antenna at the left board edge, away from the USB connector |
| U4 optical sensor (bottom) | Pin 1 on the SDA pad. Reversed, it will not work |
| U3, U5 | Pin 1 on the marked corner |
| U2, U6, Q1 | Body and legs line up with the pads |
| D1 | Cathode band on the pad joined to BATT+. Reversed, it shorts the battery through the motor switch |
| J1 | Opening faces off the right edge |

Buy the battery, motor, window, strap and programmer separately: see the [build guide](BUILD.md#order).
