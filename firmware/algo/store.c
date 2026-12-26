/* SPDX-License-Identifier: Apache-2.0 */
#include "store.h"
#include <string.h>

#define MAGIC 0x3142424cu /* "LBB1" */

struct header { uint32_t magic, page_no; };

_Static_assert(sizeof(struct lb_record) == 20, "record layout is part of the BLE protocol");

static uint32_t page_off(const struct lb_store *s, uint32_t page_no)
{
	return page_no % s->f->pages * STORE_PAGE;
}

static uint32_t rec_off(const struct lb_store *s, uint32_t i)
{
	return page_off(s, i / STORE_PER_PAGE) + sizeof(struct header) + i % STORE_PER_PAGE * sizeof(struct lb_record);
}

static bool blank(const void *p, int n)
{
	const uint8_t *b = p;

	while (n--) {
		if (*b++ != 0xff) {
			return false;
		}
	}
	return true;
}

int lb_store_init(struct lb_store *s, const struct lb_flash *f)
{
	struct header h;
	struct lb_record r;
	uint32_t newest = 0;
	bool any = false;

	*s = (struct lb_store){ .f = f };
	for (uint32_t p = 0; p < f->pages; p++) {
		int e = f->read(p * STORE_PAGE, &h, sizeof(h));

		if (e) {
			return e;
		}
		if (h.magic == MAGIC && h.page_no % f->pages == p && (!any || h.page_no > newest)) {
			newest = h.page_no;
			any = true;
		}
	}
	if (!any) {
		return 0;
	}
	/* Next free slot follows the last non-blank one, so a torn write is never overwritten. */
	uint32_t used = 0;

	for (uint32_t i = 0; i < STORE_PER_PAGE; i++) {
		int e = f->read(rec_off(s, newest * STORE_PER_PAGE + i), &r, sizeof(r));

		if (e) {
			return e;
		}
		if (!blank(&r, sizeof(r))) {
			used = i + 1;
		}
	}
	s->head = newest * STORE_PER_PAGE + used;

	uint32_t first = newest;

	while (first > 0 && newest - first + 1 < f->pages) {
		if (f->read(page_off(s, first - 1), &h, sizeof(h)) || h.magic != MAGIC || h.page_no != first - 1) {
			break;
		}
		first--;
	}
	s->oldest = first * STORE_PER_PAGE;
	return 0;
}

int lb_store_append(struct lb_store *s, struct lb_record *r)
{
	uint32_t page = s->head / STORE_PER_PAGE;
	int e;

	if (s->head % STORE_PER_PAGE == 0) {
		struct header h = { MAGIC, page };

		if (page >= s->f->pages && s->oldest < (page - s->f->pages + 1) * STORE_PER_PAGE) {
			s->oldest = (page - s->f->pages + 1) * STORE_PER_PAGE;
		}
		e = s->f->erase(page_off(s, page));
		e = e ? e : s->f->write(page_off(s, page), &h, sizeof(h));
		if (e) {
			return e;
		}
	}
	r->seq = (uint16_t)s->head;
	r->crc = lb_crc8(r, sizeof(*r) - 1);
	e = s->f->write(rec_off(s, s->head), r, sizeof(*r));
	s->head++; /* never reuse a slot, even after a failed write */
	return e;
}

int lb_store_read(struct lb_store *s, uint32_t i, struct lb_record *r)
{
	if (i < s->oldest || i >= s->head) {
		return -1;
	}
	int e = s->f->read(rec_off(s, i), r, sizeof(*r));

	if (e) {
		return e < 0 ? e : -e;
	}
	return r->crc == lb_crc8(r, sizeof(*r) - 1) && r->seq == (uint16_t)i ? 0 : 1;
}
