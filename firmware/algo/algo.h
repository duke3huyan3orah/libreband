/* LibreBand health algorithms. Portable C: no RTOS or hardware dependencies.
 * Wellness estimates only; not a medical device. SPDX-License-Identifier: Apache-2.0 */
#pragma once
#include <stdbool.h>
#include <stdint.h>

#define PPG_HZ 50
#define ACC_HZ 25
#define PPG_WIN (8 * PPG_HZ)
#define ACC_WIN (8 * ACC_HZ)
#define RR_MAX 256 /* one minute at up to 220 bpm, with room */

enum { REC_WORN = 1, REC_CHARGING = 2, REC_TIME_SET = 4, REC_STILL = 8 };

/* One minute of data. 20 bytes little-endian: fits one default-MTU notification. */
struct __attribute__((packed)) lb_record {
	uint32_t time;     /* Unix seconds, start of the minute */
	uint16_t seq;      /* rolls over */
	uint8_t hr;        /* mean bpm, 0 = no valid reading */
	uint8_t hr_min, hr_max;
	uint8_t rmssd;     /* ms, 0 = not measured (needs stillness) */
	uint8_t resp4;     /* breaths per minute x4, 0 = not measured */
	uint8_t spo2;      /* percent, 0 = not measured; uncalibrated */
	int16_t temp_c100; /* skin temperature, 0.01 C; INT16_MIN = none */
	uint16_t steps;
	uint8_t motion;    /* mean movement, 4 mg per count, saturating */
	uint8_t battery;   /* percent */
	uint8_t flags;
	uint8_t crc;       /* CRC-8 (poly 0x07) of the first 19 bytes */
};

struct biquad { float b0, b1, b2, a1, a2, z1, z2; };

struct lb_algo {
	struct biquad hp, lp;
	float ppg[PPG_WIN], acc[ACC_WIN];
	uint32_t ppg_n, acc_n;
	float dc;                      /* slow PPG baseline */
	/* beat detector */
	float y1, y2, env;
	double last_beat_ms;
	float rr_hist[5]; uint8_t rr_hist_n;
	uint16_t rr[RR_MAX]; uint16_t rr_n; /* 0 entries mark a gap */
	uint16_t live_rr[8]; uint8_t live_rr_n;
	/* heart rate */
	float hr; uint8_t hr_age;
	float hr_sum; uint16_t hr_cnt; uint8_t hr_lo, hr_hi;
	/* motion */
	float g_mean, step_lp; double motion_sum; uint32_t motion_cnt;
	float motion_1s, motion_acc; uint8_t motion_acc_n; float motion_peak;
	bool step_high; uint32_t last_step_n; uint8_t step_run; uint32_t steps, steps_mark;
};

void lb_algo_init(struct lb_algo *a);
void lb_algo_ppg(struct lb_algo *a, uint32_t green);           /* call at PPG_HZ */
void lb_algo_accel(struct lb_algo *a, float x, float y, float z); /* g, at ACC_HZ */
/* Fills hr, rmssd, resp, steps, motion and REC_STILL, then resets minute totals. */
void lb_algo_minute(struct lb_algo *a, struct lb_record *r);
/* Percent, or 0 if the signal is unusable. Arrays are raw samples at PPG_HZ. */
uint8_t lb_spo2(const uint32_t *red, const uint32_t *ir, int n);
uint8_t lb_battery_percent(int mv);
uint8_t lb_crc8(const void *data, int len);
