# Bluetooth protocol

The band also offers the standard Heart Rate and Battery services, so other fitness apps can use it after pairing.

LibreBand service: `4c420000-7a3d-4b1e-9c55-1d0f6a2b9e31`. Everything is little-endian and needs an encrypted, bonded connection. New bonds are accepted only while the band is charging.

| Characteristic | UUID starts | Use |
|---|---|---|
| Status | `4c420001` | Read 20 bytes: version, battery %, flags, heart rate, then four u32: time, oldest index, next index, alarm |
| Control | `4c420002` | Write 5 bytes: command, then a u32 value |
| Records | `4c420003` | Notifies 20-byte records, then 20 bytes of `0xFF` at the end |

| Command | Value |
|---|---|
| 1 Set time | Unix seconds |
| 2 Sync | First record index to send |
| 3 Buzz | Number of pulses |
| 4 Alarm | Unix seconds, 0 to cancel |
| 5 Stop sync | Ignored |

The record layout is `struct lb_record` in [algo.h](../firmware/algo/algo.h). Flags: 1 worn, 2 charging, 4 clock was set, 8 still.
