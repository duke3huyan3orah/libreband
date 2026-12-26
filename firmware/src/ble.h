/* Bluetooth services. Protocol: docs/PROTOCOL.md. SPDX-License-Identifier: Apache-2.0 */
#pragma once
#include "../algo/store.h"

struct __attribute__((packed)) lb_status { /* 20 bytes */
	uint8_t version, battery, flags, hr;
	uint32_t time, oldest, head, alarm;
};

/* provided by main.c */
void app_status(struct lb_status *s);
void app_set_time(uint32_t unix_time);
void app_set_alarm(uint32_t unix_time); /* 0 cancels */
void app_buzz(uint8_t pulses);
int app_read_record(uint32_t index, struct lb_record *r);
bool app_on_charger(void);

int ble_init(void);
void ble_live(uint8_t hr, const uint16_t *rr_ms, int n); /* standard Heart Rate notification */
void ble_battery(uint8_t percent);
