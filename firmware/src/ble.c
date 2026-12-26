/* SPDX-License-Identifier: Apache-2.0 */
#include "ble.h"
#include <zephyr/bluetooth/bluetooth.h>
#include <zephyr/bluetooth/conn.h>
#include <zephyr/bluetooth/gatt.h>
#include <zephyr/bluetooth/services/bas.h>
#include <zephyr/kernel.h>
#include <zephyr/settings/settings.h>
#include <zephyr/sys/byteorder.h>

#define LB_UUID(n) BT_UUID_128_ENCODE(0x4c420000 + (n), 0x7a3d, 0x4b1e, 0x9c55, 0x1d0f6a2b9e31)
static const struct bt_uuid_128 u_svc = BT_UUID_INIT_128(LB_UUID(0)), u_status = BT_UUID_INIT_128(LB_UUID(1)),
				u_control = BT_UUID_INIT_128(LB_UUID(2)), u_records = BT_UUID_INIT_128(LB_UUID(3));

enum { OP_TIME = 1, OP_SYNC = 2, OP_BUZZ = 3, OP_ALARM = 4, OP_STOP = 5 };

static struct bt_conn *peer;
static bool hr_on, rec_on;
static atomic_t sync_next, syncing;
static void sync_work(struct k_work *w);
static K_WORK_DELAYABLE_DEFINE(sync_job, sync_work);

static ssize_t rd_status(struct bt_conn *c, const struct bt_gatt_attr *a, void *buf, uint16_t len, uint16_t off)
{
	struct lb_status s;

	app_status(&s);
	return bt_gatt_attr_read(c, a, buf, len, off, &s, sizeof(s));
}

static ssize_t wr_control(struct bt_conn *c, const struct bt_gatt_attr *a, const void *buf, uint16_t len, uint16_t off, uint8_t fl)
{
	const uint8_t *p = buf;
	uint32_t v = len == 5 ? sys_get_le32(p + 1) : 0;

	if (off) {
		return BT_GATT_ERR(BT_ATT_ERR_INVALID_OFFSET);
	}
	if (len != 5) {
		return BT_GATT_ERR(BT_ATT_ERR_INVALID_ATTRIBUTE_LEN);
	}
	switch (p[0]) {
	case OP_TIME: app_set_time(v); break;
	case OP_SYNC:
		atomic_set(&sync_next, v);
		atomic_set(&syncing, 1);
		k_work_reschedule(&sync_job, K_NO_WAIT);
		break;
	case OP_BUZZ: app_buzz(MIN(v, 10)); break;
	case OP_ALARM: app_set_alarm(v); break;
	case OP_STOP: atomic_set(&syncing, 0); break;
	default: return BT_GATT_ERR(BT_ATT_ERR_NOT_SUPPORTED);
	}
	return len;
}

static void ccc_rec(const struct bt_gatt_attr *a, uint16_t v) { rec_on = v == BT_GATT_CCC_NOTIFY; }
static void ccc_hr(const struct bt_gatt_attr *a, uint16_t v) { hr_on = v == BT_GATT_CCC_NOTIFY; }

/* Everything personal needs an encrypted, bonded link. */
BT_GATT_SERVICE_DEFINE(lb_svc, BT_GATT_PRIMARY_SERVICE(&u_svc),
	BT_GATT_CHARACTERISTIC(&u_status.uuid, BT_GATT_CHRC_READ, BT_GATT_PERM_READ_ENCRYPT, rd_status, NULL, NULL),
	BT_GATT_CHARACTERISTIC(&u_control.uuid, BT_GATT_CHRC_WRITE, BT_GATT_PERM_WRITE_ENCRYPT, NULL, wr_control, NULL),
	BT_GATT_CHARACTERISTIC(&u_records.uuid, BT_GATT_CHRC_NOTIFY, BT_GATT_PERM_NONE, NULL, NULL, NULL),
	BT_GATT_CCC(ccc_rec, BT_GATT_PERM_READ | BT_GATT_PERM_WRITE_ENCRYPT));

BT_GATT_SERVICE_DEFINE(hr_svc, BT_GATT_PRIMARY_SERVICE(BT_UUID_HRS),
	BT_GATT_CHARACTERISTIC(BT_UUID_HRS_MEASUREMENT, BT_GATT_CHRC_NOTIFY, BT_GATT_PERM_NONE, NULL, NULL, NULL),
	BT_GATT_CCC(ccc_hr, BT_GATT_PERM_READ | BT_GATT_PERM_WRITE_ENCRYPT));

/* Streams stored records, then one all-0xFF record to mark the end. */
static void sync_work(struct k_work *w)
{
	const struct bt_gatt_attr *at = &lb_svc.attrs[6];
	struct lb_record r;
	int e = 0;

	for (int burst = 0; burst < 16 && atomic_get(&syncing) && peer && rec_on; burst++) {
		uint32_t i = atomic_get(&sync_next);
		struct lb_status s;

		app_status(&s);
		if (i < s.oldest) {
			i = s.oldest;
		}
		if (i >= s.head) {
			memset(&r, 0xff, sizeof(r));
			e = bt_gatt_notify(peer, at, &r, sizeof(r));
			if (!e) {
				atomic_set(&syncing, 0);
			}
			break;
		}
		if (app_read_record(i, &r) == 0) {
			e = bt_gatt_notify(peer, at, &r, sizeof(r));
			if (e) {
				break; /* buffers full: retry this record shortly */
			}
		}
		atomic_set(&sync_next, i + 1);
	}
	if (atomic_get(&syncing) && peer && rec_on) {
		k_work_reschedule(&sync_job, K_MSEC(e ? 30 : 5));
	}
}

static const struct bt_data ad[] = {
	BT_DATA_BYTES(BT_DATA_FLAGS, BT_LE_AD_GENERAL | BT_LE_AD_NO_BREDR),
	BT_DATA_BYTES(BT_DATA_UUID128_ALL, LB_UUID(0)),
};
static const struct bt_data sd[] = { BT_DATA(BT_DATA_NAME_COMPLETE, CONFIG_BT_DEVICE_NAME, sizeof(CONFIG_BT_DEVICE_NAME) - 1) };

static void advertise(struct k_work *w)
{
	bt_le_adv_start(BT_LE_ADV_PARAM(BT_LE_ADV_OPT_CONNECTABLE, 1600, 1760, NULL), ad, ARRAY_SIZE(ad), sd, ARRAY_SIZE(sd));
}
static K_WORK_DEFINE(adv_job, advertise);

static void connected(struct bt_conn *c, uint8_t err)
{
	if (!err) {
		peer = bt_conn_ref(c);
	}
}

static void disconnected(struct bt_conn *c, uint8_t why)
{
	atomic_set(&syncing, 0);
	if (peer) {
		bt_conn_unref(peer);
		peer = NULL;
	}
}
static void recycled(void) { k_work_submit(&adv_job); }
BT_CONN_CB_DEFINE(cbs) = { .connected = connected, .disconnected = disconnected, .recycled = recycled };

/* New phones may pair only while the band is on its charger, so strangers nearby cannot. */
static enum bt_security_err pairing_accept(struct bt_conn *c, const struct bt_conn_pairing_feat *const f)
{
	return app_on_charger() ? BT_SECURITY_ERR_SUCCESS : BT_SECURITY_ERR_PAIR_NOT_ALLOWED;
}
static const struct bt_conn_auth_cb auth = { .pairing_accept = pairing_accept };

int ble_init(void)
{
	int e = bt_enable(NULL);

	if (e) {
		return e;
	}
	settings_load();
	bt_conn_auth_cb_register(&auth);
	advertise(NULL);
	return 0;
}

void ble_live(uint8_t hr, const uint16_t *rr, int n)
{
	uint8_t b[2 + 2 * 8] = { n ? 0x10 : 0, hr };

	n = MIN(n, 8);
	for (int i = 0; i < n; i++) {
		sys_put_le16(rr[i] * 1024 / 1000, b + 2 + 2 * i);
	}
	if (hr_on && peer) {
		bt_gatt_notify(peer, &hr_svc.attrs[1], b, 2 + 2 * n);
	}
}

void ble_battery(uint8_t p) { bt_bas_set_battery_level(p); }
