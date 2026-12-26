/* Circular minute log in flash. Survives resets; oldest page is recycled when full.
 * Portable: flash access goes through callbacks. SPDX-License-Identifier: Apache-2.0 */
#pragma once
#include "algo.h"

#define STORE_PAGE 4096
#define STORE_PER_PAGE 204 /* 8-byte header + 204 x 20-byte records */

struct lb_flash {
	int (*read)(uint32_t off, void *buf, uint32_t len);
	int (*write)(uint32_t off, const void *buf, uint32_t len);
	int (*erase)(uint32_t off); /* one page */
	uint16_t pages;
};

struct lb_store {
	const struct lb_flash *f;
	uint32_t head;   /* index of the next record, counting from first use */
	uint32_t oldest; /* index of the oldest record still stored */
};

int lb_store_init(struct lb_store *s, const struct lb_flash *f);
int lb_store_append(struct lb_store *s, struct lb_record *r); /* sets seq and crc */
/* 0 = ok, 1 = damaged record (skip it), negative = out of range or flash error */
int lb_store_read(struct lb_store *s, uint32_t index, struct lb_record *r);
