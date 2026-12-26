/* MAXM86161 optical sensor. SPDX-License-Identifier: Apache-2.0 */
#pragma once
#include <stdint.h>

enum ppg_mode { PPG_OFF, PPG_GREEN, PPG_SPO2 };

int ppg_init(void);                /* resets the part and checks its ID */
int ppg_set_mode(enum ppg_mode m); /* 50 samples/s; flushes the FIFO */
int ppg_set_current(uint8_t pa);   /* green LED drive, 0 to 255 */
/* Reads up to max samples. SPO2 mode fills red and ir; GREEN mode fills green.
 * Returns the sample count, or a negative error. */
int ppg_read(uint32_t *green_or_red, uint32_t *ir, int max);
