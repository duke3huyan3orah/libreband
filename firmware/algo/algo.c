/* SPDX-License-Identifier: Apache-2.0 */
#include "algo.h"
#include <math.h>
#include <string.h>

#define STILL_G 0.04f

static void biquad_init(struct biquad *q, float fc, float fs, bool high)
{
	float w = 6.2831853f * fc / fs, c = cosf(w), al = sinf(w) / 1.41421356f, a0 = 1 + al;
	float k = high ? (1 + c) / 2 : (1 - c) / 2;

	*q = (struct biquad){ .b0 = k / a0, .b1 = (high ? -2 : 2) * k / a0, .b2 = k / a0,
			      .a1 = -2 * c / a0, .a2 = (1 - al) / a0 };
}

static float biquad(struct biquad *q, float x)
{
	float y = q->b0 * x + q->z1;

	q->z1 = q->b1 * x - q->a1 * y + q->z2;
	q->z2 = q->b2 * x - q->a2 * y;
	return y;
}

void lb_algo_init(struct lb_algo *a)
{
	memset(a, 0, sizeof(*a));
	biquad_init(&a->hp, 0.5f, PPG_HZ, true);
	biquad_init(&a->lp, 4.0f, PPG_HZ, false);
	a->g_mean = 1;
	a->hr_age = 255;
	a->hr_lo = 255;
}

/* Sub-sample offset of a peak from three points around it. */
static float parabola(float l, float m, float r)
{
	float d = l - 2 * m + r;

	return fabsf(d) < 1e-12f ? 0 : 0.5f * (l - r) / d;
}

/* Normalised autocorrelation of a ring buffer at one lag. */
static float acf(const float *x, int n, uint32_t head, int lag)
{
	float s = 0, e1 = 0, e2 = 0;

	for (int i = 0; i + lag < n; i++) {
		float p = x[(head + i) % n], q = x[(head + i + lag) % n];

		s += p * q;
		e1 += p * p;
		e2 += q * q;
	}
	return s / (sqrtf(e1 * e2) + 1e-12f);
}

/* Shortest strong period in [lo, hi] samples; returns 0 if nothing repeats. */
static float period(const float *x, int n, uint32_t head, int lo, int hi, float min_r, float *rs)
{
	float best = 0;

	for (int l = lo - 1; l <= hi + 1; l++) {
		rs[l - lo + 1] = acf(x, n, head, l);
	}
	for (int l = lo; l <= hi; l++) {
		float r = rs[l - lo + 1];

		if (r >= rs[l - lo] && r > rs[l - lo + 2] && r > best) {
			best = r;
		}
	}
	if (best < min_r) {
		return 0;
	}
	for (int l = lo; l <= hi; l++) {
		const float *p = &rs[l - lo + 1];

		if (p[0] >= p[-1] && p[0] > p[1] && p[0] >= 0.85f * best) {
			return l + parabola(p[-1], p[0], p[1]);
		}
	}
	return 0;
}

/* Removes the part of the PPG window that follows arm movement (least squares on the
 * accelerometer signal and a copy delayed by a quarter of the step period). */
static const float *cancel_motion(const struct lb_algo *a, float step_period)
{
	static float w[PPG_WIN];
	uint32_t ph = a->ppg_n % PPG_WIN, ah = a->acc_n % ACC_WIN;
	int q = (int)lroundf(step_period / 4);
	float s11 = 1e-9f, s22 = 1e-9f, s12 = 0, b1 = 0, b2 = 0;

	for (int pass = 0; pass < 2; pass++) {
		float det = s11 * s22 - s12 * s12, k1 = (b1 * s22 - b2 * s12) / det, k2 = (b2 * s11 - b1 * s12) / det;

		for (int i = 0; i < PPG_WIN; i++) {
			float y = a->ppg[(ph + i) % PPG_WIN], r1 = 0, r2 = 0;

			if (i / 2 >= q) { /* two PPG samples per accelerometer sample */
				float u = (i & 1) * 0.5f;
				int j = i / 2, j1 = j + 1 < ACC_WIN ? j + 1 : j;

				r1 = (1 - u) * a->acc[(ah + j) % ACC_WIN] + u * a->acc[(ah + j1) % ACC_WIN];
				r2 = (1 - u) * a->acc[(ah + j - q) % ACC_WIN] + u * a->acc[(ah + j1 - q) % ACC_WIN];
			}
			if (pass) {
				w[i] = y - k1 * r1 - k2 * r2;
			} else {
				s11 += r1 * r1; s22 += r2 * r2; s12 += r1 * r2; b1 += y * r1; b2 += y * r2;
			}
		}
	}
	return w;
}

static void update_hr(struct lb_algo *a)
{
	enum { LO = 13, HI = 100 }; /* 230 to 30 bpm */
	static float rs[HI - LO + 3], ra[52];
	float p, bpm;

	if (a->hr_age < 255) {
		a->hr_age++;
	}
	if (a->ppg_n < PPG_WIN) {
		return;
	}
	float c = 0;

	if (a->motion_1s > 0.03f && a->acc_n >= ACC_WIN) {
		c = period(a->acc, ACC_WIN, a->acc_n % ACC_WIN, 7, 50, 0.5f, ra);
	}
	if (c > 0) {
		p = period(cancel_motion(a, c), PPG_WIN, 0, LO, HI, 0.5f, rs);
	} else {
		p = period(a->ppg, PPG_WIN, a->ppg_n % PPG_WIN, LO, HI, 0.5f, rs);
	}
	if (p <= 0) {
		return;
	}
	bpm = 60.0f * PPG_HZ / p;

	/* If what remains still matches the step rhythm, look near the last heart rate. */
	if (c > 0 && a->hr > 0 && a->hr_age < 60) {
		float cad = 60.0f * ACC_HZ / c;

		if ((fabsf(bpm - cad) < 0.05f * cad || fabsf(bpm - 2 * cad) < 0.05f * bpm) &&
		    fabsf(bpm - a->hr) > 0.08f * a->hr) {
			int c0 = (int)(60.0f * PPG_HZ / a->hr), bl = 0;
			float br = 0.3f;

			for (int l = (int)(c0 * 0.85f); l <= (int)(c0 * 1.15f); l++) {
				if (l > LO && l < HI && rs[l - LO + 1] > br &&
				    rs[l - LO + 1] >= rs[l - LO] && rs[l - LO + 1] >= rs[l - LO + 2]) {
					br = rs[l - LO + 1];
					bl = l;
				}
			}
			if (!bl) {
				return; /* hold rather than report the step rate */
			}
			bpm = 60.0f * PPG_HZ / bl;
		}
	}
	if (a->hr <= 0 || a->hr_age > 10) {
		a->hr = bpm;
	} else if (fabsf(bpm - a->hr) < 0.25f * a->hr) {
		a->hr += 0.4f * (bpm - a->hr);
	} else {
		return; /* implausible jump: wait for it to persist */
	}
	a->hr_age = 0;
	a->hr_sum += a->hr;
	a->hr_cnt++;

	uint8_t h = (uint8_t)lroundf(a->hr);

	a->hr_lo = h < a->hr_lo ? h : a->hr_lo;
	a->hr_hi = h > a->hr_hi ? h : a->hr_hi;
}

static float median5(const float *v, int n)
{
	float t[5];

	memcpy(t, v, n * sizeof(float));
	for (int i = 1; i < n; i++) {
		for (int j = i; j > 0 && t[j] < t[j - 1]; j--) {
			float s = t[j]; t[j] = t[j - 1]; t[j - 1] = s;
		}
	}
	return t[n / 2];
}

static void beat(struct lb_algo *a, double ms)
{
	float rr = (float)(ms - a->last_beat_ms), med = a->rr_hist_n ? median5(a->rr_hist, a->rr_hist_n) : 0;

	if (a->last_beat_ms > 0 && rr < (med > 0 ? fmaxf(270, 0.5f * med) : 270)) {
		return; /* refractory: dicrotic wave or noise */
	}
	bool first = a->last_beat_ms <= 0;

	a->last_beat_ms = ms;
	if (first || rr > 2200) {
		a->rr_hist_n = 0;
		return;
	}
	bool ok = a->motion_1s < STILL_G && (a->rr_hist_n < 3 || fabsf(rr - med) < 0.2f * med) &&
		  (a->hr <= 0 || fabsf(rr - 60000.0f / a->hr) < 0.35f * 60000.0f / a->hr);

	if (a->rr_hist_n == 5) {
		memmove(a->rr_hist, a->rr_hist + 1, 4 * sizeof(float));
		a->rr_hist_n--;
	}
	a->rr_hist[a->rr_hist_n++] = rr;
	if (a->rr_n < RR_MAX) {
		a->rr[a->rr_n++] = ok ? (uint16_t)lroundf(rr) : 0;
	}
	if (ok && a->live_rr_n < 8) {
		a->live_rr[a->live_rr_n++] = (uint16_t)lroundf(rr);
	}
}

void lb_algo_ppg(struct lb_algo *a, uint32_t green)
{
	float x = (float)green, y;

	if (a->ppg_n == 0) {
		a->dc = x;
	}
	a->dc += 0.01f * (x - a->dc);
	/* Blood absorbs light, so a pulse is a dip. Invert and scale by the baseline. */
	y = biquad(&a->lp, biquad(&a->hp, a->dc > 1 ? (a->dc - x) / a->dc : 0));
	a->ppg[a->ppg_n % PPG_WIN] = y;
	a->ppg_n++;

	a->env *= 0.995f;
	if (a->y1 > a->env) {
		a->env = a->y1;
	}
	if (a->ppg_n > 3 * PPG_HZ && a->y1 > a->y2 && a->y1 >= y && a->y1 > 0.5f * a->env) {
		beat(a, (a->ppg_n - 2 + parabola(a->y2, a->y1, y)) * (1000.0 / PPG_HZ));
	}
	a->y2 = a->y1;
	a->y1 = y;
	if (a->ppg_n % PPG_HZ == 0) {
		update_hr(a);
	}
}

void lb_algo_accel(struct lb_algo *a, float x, float y, float z)
{
	float d = sqrtf(x * x + y * y + z * z) - a->g_mean;

	a->g_mean += 0.02f * d;
	a->acc[a->acc_n % ACC_WIN] = d;
	a->acc_n++;
	a->motion_sum += fabsf(d);
	a->motion_cnt++;
	a->motion_acc += fabsf(d);
	if (++a->motion_acc_n == ACC_HZ) {
		a->motion_1s = a->motion_acc / ACC_HZ;
		a->motion_peak = fmaxf(a->motion_peak, a->motion_1s);
		a->motion_acc = 0;
		a->motion_acc_n = 0;
	}

	/* Steps: rhythmic peaks, counted once eight arrive in a row. */
	a->step_lp += 0.45f * (d - a->step_lp);
	if (!a->step_high && a->step_lp > 0.07f) {
		uint32_t gap = a->acc_n - a->last_step_n;

		a->step_high = true;
		if (gap >= 6) {
			a->step_run = gap <= 40 ? (a->step_run < 255 ? a->step_run + 1 : 255) : 1;
			a->steps += a->step_run == 8 ? 8 : a->step_run > 8 ? 1 : 0;
			a->last_step_n = a->acc_n;
		}
	} else if (a->step_high && a->step_lp < 0.0f) {
		a->step_high = false;
	}
}

static uint8_t rmssd(const uint16_t *rr, int n)
{
	double s = 0;
	int c = 0;

	for (int i = 1; i < n; i++) {
		if (rr[i] && rr[i - 1]) {
			double d = (double)rr[i] - rr[i - 1];

			s += d * d;
			c++;
		}
	}
	if (c < 20) {
		return 0;
	}
	double v = sqrt(s / c);

	return v > 255 ? 255 : v < 1 ? 1 : (uint8_t)lround(v);
}

/* Breathing modulates beat spacing; find its period in RR resampled at 4 Hz. */
static uint8_t resp(const uint16_t *rr, int n)
{
	enum { M = 240 };
	static float x[M], rs[36];
	float t = 0, prev = 0, mean = 0;
	int k = 0, gaps = 0;

	for (int i = 0; i < n && k < M; i++) {
		if (!rr[i]) {
			gaps++;
			continue;
		}
		float cur = rr[i], end = t + cur;

		if (prev == 0) {
			prev = cur;
		}
		for (; k < M && k * 250.0f < end; k++) {
			float u = (k * 250.0f - t) / cur;

			x[k] = prev + (cur - prev) * u;
		}
		t = end;
		prev = cur;
	}
	if (k < 160 || gaps > 3) {
		return 0;
	}
	/* remove slow drift with a centred 12 s mean */
	static float y[M];

	for (int i = 0; i < k; i++) {
		int lo = i > 24 ? i - 24 : 0, hi = i + 24 < k ? i + 24 : k - 1;

		mean = 0;
		for (int j = lo; j <= hi; j++) {
			mean += x[j];
		}
		y[i] = x[i] - mean / (hi - lo + 1);
	}
	float p = period(y, k, 0, 8, 40, 0.35f, rs); /* 30 to 6 breaths/min */

	return p > 0 ? (uint8_t)lroundf(4 * 240.0f / p) : 0;
}

void lb_algo_minute(struct lb_algo *a, struct lb_record *r)
{
	bool ok = a->hr_cnt >= 10;
	float m = a->motion_cnt ? (float)(a->motion_sum / a->motion_cnt) * 250.0f : 0;

	r->hr = ok ? (uint8_t)lroundf(a->hr_sum / a->hr_cnt) : 0;
	r->hr_min = ok ? a->hr_lo : 0;
	r->hr_max = ok ? a->hr_hi : 0;
	r->rmssd = ok ? rmssd(a->rr, a->rr_n) : 0;
	r->resp4 = ok ? resp(a->rr, a->rr_n) : 0;
	r->steps = (uint16_t)(a->steps - a->steps_mark);
	r->motion = m > 255 ? 255 : (uint8_t)lroundf(m);
	r->flags = (r->flags & ~REC_STILL) | (a->motion_peak < STILL_G ? REC_STILL : 0);
	a->steps_mark = a->steps;
	a->hr_sum = 0;
	a->hr_cnt = 0;
	a->hr_lo = 255;
	a->hr_hi = 0;
	a->rr_n = 0;
	a->motion_sum = 0;
	a->motion_cnt = 0;
	a->motion_peak = 0;
}

static float ac_over_dc(const uint32_t *v, int n, float *filtered)
{
	struct biquad hp, lp;
	double dc = 0, e = 0;
	int skip = 3 * PPG_HZ;

	biquad_init(&hp, 0.5f, PPG_HZ, true);
	biquad_init(&lp, 4.0f, PPG_HZ, false);
	for (int i = 0; i < n; i++) {
		dc += v[i];
	}
	dc /= n;
	for (int i = 0; i < n; i++) {
		float y = biquad(&lp, biquad(&hp, (float)(v[i] - dc)));

		filtered[i] = y;
		e += i >= skip ? y * y : 0;
	}
	return dc < 1000 ? 0 : (float)(sqrt(e / (n - skip)) / dc);
}

uint8_t lb_spo2(const uint32_t *red, const uint32_t *ir, int n)
{
	static float fr[20 * PPG_HZ], fi[20 * PPG_HZ];
	double s = 0, er = 0, ei = 0;

	if (n < 8 * PPG_HZ || n > 20 * PPG_HZ) {
		return 0;
	}
	float ar = ac_over_dc(red, n, fr), ai = ac_over_dc(ir, n, fi);

	for (int i = 3 * PPG_HZ; i < n; i++) {
		s += fr[i] * fi[i];
		er += fr[i] * fr[i];
		ei += fi[i] * fi[i];
	}
	/* Red and IR must show the same pulse, with usable strength. */
	if (ai < 0.0005f || ar <= 0 || s / (sqrt(er * ei) + 1e-9) < 0.9) {
		return 0;
	}
	/* Generic textbook line. Replace after calibrating against a reference oximeter. */
	float v = 110.0f - 25.0f * ar / ai;

	return v < 70 ? 0 : v > 100 ? 100 : (uint8_t)lroundf(v);
}

uint8_t lb_battery_percent(int mv)
{
	static const uint16_t t[][2] = { { 3300, 0 }, { 3600, 8 }, { 3700, 22 }, { 3770, 40 }, { 3850, 57 },
					 { 3950, 72 }, { 4050, 85 }, { 4150, 97 }, { 4180, 100 } };

	if (mv <= t[0][0]) {
		return 0;
	}
	for (int i = 1; i < 9; i++) {
		if (mv <= t[i][0]) {
			return t[i - 1][1] + (mv - t[i - 1][0]) * (t[i][1] - t[i - 1][1]) / (t[i][0] - t[i - 1][0]);
		}
	}
	return 100;
}

uint8_t lb_crc8(const void *data, int len)
{
	const uint8_t *p = data;
	uint8_t c = 0;

	while (len--) {
		c ^= *p++;
		for (int i = 0; i < 8; i++) {
			c = c & 0x80 ? (uint8_t)(c << 1) ^ 7 : (uint8_t)(c << 1);
		}
	}
	return c;
}
