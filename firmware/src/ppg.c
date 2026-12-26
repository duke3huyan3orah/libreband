/* MAXM86161 driver. Register addresses cross-checked against two open-source drivers;
 * see hardware/SOURCES.md for what still needs checking against the datasheet.
 * SPDX-License-Identifier: Apache-2.0 */
#include "ppg.h"
#include <errno.h>
#include <zephyr/drivers/i2c.h>
#include <zephyr/kernel.h>

#define ADDR 0x62
enum { STATUS1 = 0x00, FIFO_WR = 0x04, FIFO_RD = 0x05, OVF = 0x06, FIFO_COUNT = 0x07, FIFO_DATA = 0x08,
       FIFO_CFG1 = 0x09, FIFO_CFG2 = 0x0A, SYSTEM = 0x0D, PPG_CFG1 = 0x11, PPG_CFG2 = 0x12, PPG_CFG3 = 0x13,
       PD_BIAS = 0x15, LED_SEQ1 = 0x20, LED_SEQ2 = 0x21, LED_SEQ3 = 0x22, LED1_PA = 0x23, LED2_PA = 0x24,
       LED3_PA = 0x25, LED_RANGE = 0x2A, PART_ID = 0xFF };
enum { SEQ_NONE = 0, SEQ_GREEN = 1, SEQ_IR = 2, SEQ_RED = 3 };

static const struct device *const bus = DEVICE_DT_GET(DT_NODELABEL(i2c0));
static enum ppg_mode mode;
static uint8_t green_pa = 0x20;

static int wr(uint8_t reg, uint8_t v) { return i2c_reg_write_byte(bus, ADDR, reg, v); }

int ppg_init(void)
{
	uint8_t id = 0;
	int e = wr(SYSTEM, 0x01); /* soft reset */

	k_msleep(5);
	e = e ? e : i2c_reg_read_byte(bus, ADDR, PART_ID, &id);
	if (e) {
		return e;
	}
	return id == 0x36 ? ppg_set_mode(PPG_OFF) : -ENODEV;
}

int ppg_set_current(uint8_t pa)
{
	green_pa = pa;
	return wr(LED1_PA, pa);
}

int ppg_set_mode(enum ppg_mode m)
{
	int e = wr(SYSTEM, 0x02); /* shut down while changing settings */

	mode = m;
	if (e || m == PPG_OFF) {
		return e;
	}
	const uint8_t cfg[][2] = {
		{ PPG_CFG1, 0x0F },           /* ambient cancellation on, widest ADC range, 117 us pulses */
		{ PPG_CFG2, 0x01 << 3 },      /* 50 samples/s, no averaging */
		{ PPG_CFG3, 0xC0 },           /* longest LED settling time */
		{ PD_BIAS, 0x40 },
		{ LED_RANGE, 0x00 },          /* lowest current range */
		{ LED1_PA, green_pa }, { LED2_PA, 0x30 }, { LED3_PA, 0x30 },
		{ LED_SEQ1, m == PPG_GREEN ? SEQ_GREEN : SEQ_RED | SEQ_IR << 4 },
		{ LED_SEQ2, SEQ_NONE }, { LED_SEQ3, SEQ_NONE },
		{ FIFO_CFG1, 0x0F },
		{ FIFO_CFG2, 0x10 | 0x02 },   /* flush; overwrite oldest when full */
		{ SYSTEM, 0x04 },             /* run, low-power between samples */
	};

	for (int i = 0; i < ARRAY_SIZE(cfg) && !e; i++) {
		e = wr(cfg[i][0], cfg[i][1]);
	}
	return e;
}

int ppg_read(uint32_t *a, uint32_t *ir, int max)
{
	static uint8_t buf[128 * 3];
	uint8_t n = 0;
	int per = mode == PPG_SPO2 ? 2 : 1, out = 0, e = i2c_reg_read_byte(bus, ADDR, FIFO_COUNT, &n);

	if (e) {
		return e;
	}
	int words = MIN(MIN(n, 128) / per, max) * per;

	/* The bus driver limits one transfer, so read in blocks of 40 words. */
	for (int off = 0; off < words; off += 40) {
		e = i2c_burst_read(bus, ADDR, FIFO_DATA, buf + off * 3, MIN(40, words - off) * 3);
		if (e) {
			return e;
		}
	}
	for (int i = 0; i < words; i += per, out++) {
		for (int j = 0; j < per; j++) {
			const uint8_t *p = buf + (i + j) * 3;
			uint32_t v = ((uint32_t)p[0] << 16 | p[1] << 8 | p[2]) & 0x7FFFF; /* 5-bit tag, 19-bit value */

			if (j == 0) {
				a[out] = v;
			} else {
				ir[out] = v;
			}
		}
	}
	return out;
}
