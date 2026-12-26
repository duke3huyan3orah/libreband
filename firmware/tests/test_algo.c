/* Host tests with synthetic signals of known heart rate, HRV, breathing, SpO2 and steps. */
#include "../algo/algo.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int fails;
#define NEAR(name, got, want, tol) do { double g_ = (got), w_ = (want); int ok_ = fabs(g_ - w_) <= (tol); \
	fails += !ok_; printf("%s %-46s got %7.1f  want %7.1f +/- %.1f\n", ok_ ? "ok  " : "FAIL", name, g_, w_, (double)(tol)); } while (0)

static double gauss(void)
{
	double u = (rand() + 1.0) / (RAND_MAX + 2.0), v = (rand() + 1.0) / (RAND_MAX + 2.0);
	return sqrt(-2 * log(u)) * cos(6.283185307 * v);
}
/* Systolic wave plus dicrotic bump. t = seconds since the beat; timing shortens with heart rate
 * but not beat to beat, as in real arteries. */
static double pulse(double t, double hr) { double k = sqrt(60 / hr); return exp(-pow((t - 0.2 * k) / (0.09 * k), 2)) + 0.35 * exp(-pow((t - 0.5 * k) / (0.1 * k), 2)); }

struct sim { double hr, rsa_ms, resp, jitter_ms, noise, swing_hz, swing_ppg, swing_g; int minutes; };
static struct lb_record out; static double true_rmssd;

static void run(struct sim s)
{
	static struct lb_algo a; double beat = 0, rr = 60000 / s.hr, prev = 0, sq = 0; int nd = 0;

	lb_algo_init(&a); srand(7); memset(&out, 0, sizeof(out));
	for (int n = 0; n < s.minutes * 60 * PPG_HZ; n++) {
		double ms = n * 1000.0 / PPG_HZ, t = ms / 1000;

		if (n % (60 * PPG_HZ) == 0 && n) { lb_algo_minute(&a, &out); sq = 0; nd = 0; }
		while (ms >= beat + rr) {
			beat += rr;
			rr = 60000 / s.hr + s.rsa_ms * sin(6.283185307 * s.resp / 60 * beat / 1000) + s.jitter_ms * gauss();
			if (prev) { sq += (rr - prev) * (rr - prev); nd++; }
			prev = rr;
		}
		double g = 200000 * (1 - 0.01 * pulse((ms - beat) / 1000, s.hr) - s.swing_ppg * sin(6.283185307 * s.swing_hz * t) + 0.02 * sin(t / 9)) + s.noise * gauss();
		lb_algo_ppg(&a, (uint32_t)g);
		if (n % 2 == 0) lb_algo_accel(&a, 0.002f * (float)gauss(), 0, 1 + (float)(s.swing_g * sin(6.283185307 * s.swing_hz * t) + 0.003 * gauss()));
	}
	true_rmssd = sqrt(sq / nd); lb_algo_minute(&a, &out);
}

int main(void)
{
	char nm[64];
	double hrs[] = { 40, 52, 65, 80, 110, 150, 185 };

	for (int i = 0; i < 7; i++) { run((struct sim){ .hr = hrs[i], .jitter_ms = 8, .noise = 60, .minutes = 3 }); snprintf(nm, 64, "heart rate %.0f", hrs[i]); NEAR(nm, out.hr, hrs[i], 2); }
	double jit[] = { 10, 25, 50 };
	for (int i = 0; i < 3; i++) { run((struct sim){ .hr = 58, .jitter_ms = jit[i], .noise = 40, .minutes = 3 }); snprintf(nm, 64, "HRV (RMSSD), beat jitter %.0f ms", jit[i]); NEAR(nm, out.rmssd, true_rmssd, 2 + 0.05 * true_rmssd); }
	double br[] = { 9, 13, 16, 20 };
	for (int i = 0; i < 4; i++) { run((struct sim){ .hr = 62, .rsa_ms = 45, .resp = br[i], .jitter_ms = 8, .noise = 40, .minutes = 3 }); snprintf(nm, 64, "breathing rate %.0f", br[i]); NEAR(nm, out.resp4 / 4.0, br[i], 1); }
	run((struct sim){ .hr = 132, .jitter_ms = 5, .noise = 60, .swing_hz = 1.8, .swing_ppg = 0.004, .swing_g = 0.25, .minutes = 3 });
	NEAR("heart rate 132 while walking", out.hr, 132, 5); NEAR("steps in one minute at 1.8 Hz", out.steps, 108, 5); NEAR("no HRV while moving", out.rmssd, 0, 0); NEAR("not flagged still", out.flags & REC_STILL, 0, 0);
	run((struct sim){ .hr = 95, .jitter_ms = 5, .noise = 60, .swing_hz = 1.9, .swing_ppg = 0.008, .swing_g = 0.3, .minutes = 3 });
	NEAR("heart rate 95 under strong arm swing", out.hr, 95, 5);
	run((struct sim){ .hr = 160, .jitter_ms = 4, .noise = 60, .swing_hz = 2.7, .swing_ppg = 0.006, .swing_g = 0.6, .minutes = 3 });
	NEAR("heart rate 160 running at 162 steps/min", out.hr, 160, 5);
	run((struct sim){ .hr = 60, .jitter_ms = 20, .noise = 40, .minutes = 2 });
	NEAR("no steps at rest", out.steps, 0, 0); NEAR("flagged still", !!(out.flags & REC_STILL), 1, 0);

	/* no pulse: noise only must not produce a heart rate */
	static struct lb_algo a; lb_algo_init(&a); srand(3); struct lb_record r = { 0 };
	for (int n = 0; n < 60 * PPG_HZ; n++) lb_algo_ppg(&a, 200000 + (uint32_t)(300 + 60 * gauss()));
	lb_algo_minute(&a, &r); NEAR("noise only gives no heart rate", r.hr, 0, 0);

	static uint32_t red[600], ir[600];
	for (int s = 88; s <= 98; s += 5) { double R = (110 - s) / 25.0; for (int i = 0; i < 600; i++) { double p = pulse(fmod(i / 50.0, 0.9), 66); red[i] = (uint32_t)(150000 * (1 - 0.01 * R * p)); ir[i] = (uint32_t)(180000 * (1 - 0.01 * p)); } snprintf(nm, 64, "SpO2 %d", s); NEAR(nm, lb_spo2(red, ir, 600), s, 1); }
	for (int i = 0; i < 600; i++) { red[i] = 150000 + (uint32_t)(200 + 50 * gauss()); ir[i] = 180000 + (uint32_t)(200 + 50 * gauss()); }
	NEAR("SpO2 rejects noise", lb_spo2(red, ir, 600), 0, 0);
	NEAR("battery full", lb_battery_percent(4200), 100, 0); NEAR("battery empty", lb_battery_percent(3200), 0, 0); NEAR("battery mid", lb_battery_percent(3800), 47, 4);
	NEAR("CRC-8 check value", lb_crc8("123456789", 9), 0xF4, 0);
	printf(fails ? "\n%d FAILED\n" : "\nall passed\n", fails); return !!fails;
}
