/* LibreBand firmware. SPDX-License-Identifier: Apache-2.0 */
#include "ble.h"
#include "ppg.h"
#include <hal/nrf_power.h>
#include <math.h>
#include <zephyr/drivers/adc.h>
#include <zephyr/drivers/gpio.h>
#include <zephyr/drivers/i2c.h>
#include <zephyr/drivers/sensor.h>
#include <zephyr/drivers/watchdog.h>
#include <zephyr/kernel.h>
#include <zephyr/settings/settings.h>
#include <zephyr/storage/flash_map.h>
#include <zephyr/sys/byteorder.h>

#define USER DT_PATH(zephyr_user)
#define SPO2_EVERY 10 /* minutes */
#define SPO2_N (12 * PPG_HZ)

static const struct gpio_dt_spec motor = GPIO_DT_SPEC_GET(USER, motor_gpios);
static const struct gpio_dt_spec charging = GPIO_DT_SPEC_GET(USER, charging_gpios);
static const struct adc_dt_spec vbat = ADC_DT_SPEC_GET(USER);
static const struct device *const bus = DEVICE_DT_GET(DT_NODELABEL(i2c0));
static const struct device *const imu = DEVICE_DT_GET(DT_NODELABEL(imu));
static const struct device *const wdt = DEVICE_DT_GET(DT_NODELABEL(wdt0));

static struct lb_algo algo;
static struct lb_store store;
static K_MUTEX_DEFINE(store_lock);
static struct k_spinlock clock_lock;
static int64_t clock_offset; /* Unix seconds minus uptime seconds */
static bool time_set;
static uint32_t alarm_at;
static uint8_t battery_pct, live_hr;
static bool worn;

/* ---- flash log ---- */
static const struct flash_area *fa;
static int f_rd(uint32_t o, void *b, uint32_t n) { return flash_area_read(fa, o, b, n); }
static int f_wr(uint32_t o, const void *b, uint32_t n) { return flash_area_write(fa, o, b, n); }
static int f_er(uint32_t o) { return flash_area_erase(fa, o, STORE_PAGE); }
static const struct lb_flash flash_ops = { f_rd, f_wr, f_er, FIXED_PARTITION_SIZE(log_partition) / STORE_PAGE };

/* ---- clock ---- */
static uint32_t now(void)
{
	k_spinlock_key_t k = k_spin_lock(&clock_lock);
	uint32_t t = (uint32_t)(clock_offset + k_uptime_get() / 1000);

	k_spin_unlock(&clock_lock, k);
	return t;
}

/* ---- vibration ---- */
static uint8_t pulses;
static void buzz_step(struct k_work *w);
static K_WORK_DELAYABLE_DEFINE(buzz_job, buzz_step);
static void buzz_step(struct k_work *w)
{
	bool on = pulses & 1; /* odd count = currently on */

	gpio_pin_set_dt(&motor, !on && pulses);
	if (pulses) {
		pulses--;
		k_work_reschedule(&buzz_job, K_MSEC(on ? 250 : 200));
	}
}

/* ---- called from Bluetooth ---- */
bool app_on_charger(void) { return nrf_power_usbregstatus_vbusdet_get(NRF_POWER); }
void app_buzz(uint8_t n) { pulses = n * 2; k_work_reschedule(&buzz_job, K_NO_WAIT); }
void app_set_alarm(uint32_t t) { alarm_at = t; settings_save_one("lb/alarm", &alarm_at, sizeof(alarm_at)); }
void app_set_time(uint32_t t)
{
	k_spinlock_key_t k = k_spin_lock(&clock_lock);

	clock_offset = (int64_t)t - k_uptime_get() / 1000;
	time_set = true;
	k_spin_unlock(&clock_lock, k);
}
int app_read_record(uint32_t i, struct lb_record *r)
{
	k_mutex_lock(&store_lock, K_FOREVER);
	int e = lb_store_read(&store, i, r);

	k_mutex_unlock(&store_lock);
	return e;
}
static uint8_t flags(void)
{
	return (worn ? REC_WORN : 0) | (app_on_charger() ? REC_CHARGING : 0) | (time_set ? REC_TIME_SET : 0);
}
void app_status(struct lb_status *s)
{
	*s = (struct lb_status){ .version = 1, .battery = battery_pct, .flags = flags(), .hr = live_hr,
				 .time = now(), .oldest = store.oldest, .head = store.head, .alarm = alarm_at };
}

static int load(const char *key, size_t len, settings_read_cb rd, void *arg)
{
	return settings_name_steq(key, "alarm", NULL) && len == sizeof(alarm_at) ? MIN(0, (int)rd(arg, &alarm_at, len)) : 0;
}
SETTINGS_STATIC_HANDLER_DEFINE(lb, "lb", NULL, load, NULL, NULL);

/* ---- slow sensors ---- */
static int16_t skin_temp(void) /* TMP117: one conversion per call */
{
	uint8_t b[2];

	/* one-shot, 8 averages: 125 ms */
	if (i2c_write(bus, (uint8_t[]){ 0x01, 0x0C, 0x20 }, 3, 0x48)) {
		return INT16_MIN;
	}
	k_msleep(140);
	if (i2c_burst_read(bus, 0x48, 0x00, b, 2)) {
		return INT16_MIN;
	}
	return (int16_t)((int32_t)(int16_t)sys_get_be16(b) * 100 / 128);
}

static void battery(void)
{
	int16_t raw = 0;
	struct adc_sequence seq = { .buffer = &raw, .buffer_size = sizeof(raw) };
	int32_t mv;

	adc_sequence_init_dt(&vbat, &seq);
	if (adc_read_dt(&vbat, &seq)) {
		return;
	}
	mv = raw;
	adc_raw_to_millivolts_dt(&vbat, &mv);
	battery_pct = lb_battery_percent(mv * 5);
	ble_battery(battery_pct);
}

static void imu_attr(enum sensor_channel ch, enum sensor_attribute at, int v)
{
	struct sensor_value x = { v, 0 };

	sensor_attr_set(imu, ch, at, &x);
}

/* ---- motion thread: 25 samples/s ---- */
K_MUTEX_DEFINE(algo_lock);
static void motion_loop(void *a, void *b, void *c)
{
	struct k_timer t;

	k_timer_init(&t, NULL, NULL);
	k_timer_start(&t, K_MSEC(40), K_MSEC(40));
	for (;;) {
		struct sensor_value v[3];

		k_timer_status_sync(&t);
		if (sensor_sample_fetch(imu) || sensor_channel_get(imu, SENSOR_CHAN_ACCEL_XYZ, v)) {
			continue;
		}
		k_mutex_lock(&algo_lock, K_FOREVER);
		lb_algo_accel(&algo, sensor_value_to_float(&v[0]) / 9.80665f, sensor_value_to_float(&v[1]) / 9.80665f, sensor_value_to_float(&v[2]) / 9.80665f);
		k_mutex_unlock(&algo_lock);
	}
}
K_THREAD_STACK_DEFINE(motion_stack, 2048);
static struct k_thread motion_thread;

/* Keeps the green signal mid-scale on any skin tone and decides whether the band is worn. */
static void auto_gain(uint32_t dc, bool still)
{
	static uint8_t pa = 0x20, off_count;
	uint8_t was = pa;

	if (dc > 420000 && pa > 8) {
		pa = pa * 3 / 4;
	} else if (dc < 120000 && pa < 200) {
		pa = pa * 5 / 4 + 1;
	}
	if (pa != was) {
		ppg_set_current(pa);
	}
	/* No light returns at high drive: nothing is in front of the sensor. */
	off_count = dc < 20000 && pa > 0x40 && still ? MIN(off_count + 1, 20) : 0;
	worn = off_count < 10;
}

int main(void)
{
	static uint32_t a[128], ir[128], red_buf[SPO2_N], ir_buf[SPO2_N];
	int spo2_n = -1, minutes = 0, errors = 0, wd = -1;
	uint8_t spo2 = 0;
	bool ppg_ok, imu_ok = device_is_ready(imu);

	gpio_pin_configure_dt(&motor, GPIO_OUTPUT_INACTIVE);
	gpio_pin_configure_dt(&charging, GPIO_INPUT);
	adc_channel_setup_dt(&vbat);
	lb_algo_init(&algo);
	if (flash_area_open(FIXED_PARTITION_ID(log_partition), &fa) || lb_store_init(&store, &flash_ops)) {
		app_buzz(5); /* storage fault */
	}
	settings_subsys_init();
	ble_init();
	battery();
	ppg_ok = !ppg_init() && !ppg_set_mode(PPG_GREEN);
	if (imu_ok) {
		struct sensor_value fs = { 8, 0 };

		sensor_attr_set(imu, SENSOR_CHAN_ACCEL_XYZ, SENSOR_ATTR_FULL_SCALE, &fs);
		imu_attr(SENSOR_CHAN_ACCEL_XYZ, SENSOR_ATTR_OVERSAMPLING, 1);
		imu_attr(SENSOR_CHAN_GYRO_XYZ, SENSOR_ATTR_SAMPLING_FREQUENCY, 0); /* gyroscope off: saves power */
		imu_attr(SENSOR_CHAN_ACCEL_XYZ, SENSOR_ATTR_SAMPLING_FREQUENCY, 25);
		k_thread_create(&motion_thread, motion_stack, K_THREAD_STACK_SIZEOF(motion_stack), motion_loop, NULL, NULL, NULL, 5, 0, K_NO_WAIT);
	}
	app_buzz(ppg_ok && imu_ok ? 1 : 3);

	struct wdt_timeout_cfg wc = { .window.max = 30000, .flags = WDT_FLAG_RESET_SOC };

	wd = wdt_install_timeout(wdt, &wc);
	wdt_setup(wdt, WDT_OPT_PAUSE_HALTED_BY_DBG);

	uint32_t minute = now() / 60;

	for (;;) {
		k_msleep(1000);
		wdt_feed(wdt, wd);

		int n = ppg_ok ? ppg_read(a, ir, ARRAY_SIZE(a)) : -1;

		if (n < 0 && ++errors % 10 == 0) { /* sensor stuck: restart it */
			ppg_ok = !ppg_init() && !ppg_set_mode(PPG_GREEN);
			spo2_n = -1;
		}
		if (n > 0 && spo2_n >= 0) {
			for (int i = 0; i < n && spo2_n < SPO2_N; i++, spo2_n++) {
				red_buf[spo2_n] = a[i];
				ir_buf[spo2_n] = ir[i];
			}
			if (spo2_n == SPO2_N) {
				spo2 = lb_spo2(red_buf, ir_buf, SPO2_N);
				spo2_n = -1;
				ppg_set_mode(PPG_GREEN);
			}
		} else if (n > 0) {
			uint64_t sum = 0;

			k_mutex_lock(&algo_lock, K_FOREVER);
			for (int i = 0; i < n; i++) {
				lb_algo_ppg(&algo, a[i]);
				sum += a[i];
			}
			live_hr = worn && algo.hr_age < 10 ? (uint8_t)lroundf(algo.hr) : 0;
			ble_live(live_hr, algo.live_rr, algo.live_rr_n);
			algo.live_rr_n = 0;
			bool still = algo.motion_1s < 0.04f;
			k_mutex_unlock(&algo_lock);
			auto_gain(sum / n, still);
		}

		uint32_t t = now();

		if (alarm_at && time_set && t >= alarm_at) {
			if (t - alarm_at < 600) {
				app_buzz(10);
			}
			app_set_alarm(0);
		}
		if (t / 60 == minute) {
			continue;
		}
		struct lb_record r = { .time = minute * 60, .spo2 = spo2, .flags = flags() };

		minute = t / 60;
		spo2 = 0;
		k_mutex_lock(&algo_lock, K_FOREVER);
		lb_algo_minute(&algo, &r);
		k_mutex_unlock(&algo_lock);
		if (!worn) {
			r.hr = r.hr_min = r.hr_max = r.rmssd = r.resp4 = r.spo2 = 0;
		}
		r.temp_c100 = skin_temp();
		if (minutes % 5 == 0) {
			battery();
		}
		r.battery = battery_pct;
		k_mutex_lock(&store_lock, K_FOREVER);
		lb_store_append(&store, &r);
		k_mutex_unlock(&store_lock);

		if (++minutes % SPO2_EVERY == 0 && ppg_ok && worn && (r.flags & REC_STILL)) {
			spo2_n = ppg_set_mode(PPG_SPO2) ? -1 : 0;
		}
	}
}
