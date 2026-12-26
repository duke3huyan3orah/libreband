/* Flash log tests on simulated NOR flash (bits only clear until erased). */
#include "../algo/store.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define PAGES 4
static uint8_t mem[PAGES * STORE_PAGE]; static int fail_after = -1, bad;
#define CHECK(c) do { if (!(c)) { printf("FAIL line %d: %s\n", __LINE__, #c); return 1; } } while (0)
static int rd(uint32_t o, void *b, uint32_t n) { memcpy(b, mem + o, n); return 0; }
static int wr(uint32_t o, const void *b, uint32_t n) { if (o % 4 || n % 4) bad = 1; for (uint32_t i = 0; i < n; i++) { if (fail_after == 0) return -5; if (fail_after > 0) fail_after--; if (~mem[o + i] & ((const uint8_t *)b)[i]) bad = 1; mem[o + i] &= ((const uint8_t *)b)[i]; } return 0; }
static int er(uint32_t o) { memset(mem + o, 0xff, STORE_PAGE); return 0; }
static const struct lb_flash F = { rd, wr, er, PAGES };
int main(void)
{
	struct lb_store s, t; struct lb_record r;
	memset(mem, 0xff, sizeof(mem)); CHECK(!lb_store_init(&s, &F) && s.head == 0);
	CHECK(lb_store_read(&s, 0, &r) < 0);
	for (uint32_t i = 0; i < 5000; i++) { /* wraps the 816-record log six times, rebooting often */
		r = (struct lb_record){ .time = 1000 + i * 60, .hr = i % 200 }; CHECK(!lb_store_append(&s, &r));
		if (i % 37 == 0) { CHECK(!lb_store_init(&t, &F)); CHECK(t.head == s.head && t.oldest == s.oldest); }
	}
	CHECK(s.head == 5000 && s.head - s.oldest >= (PAGES - 1) * STORE_PER_PAGE && !bad);
	for (uint32_t i = s.oldest; i < s.head; i++) { CHECK(lb_store_read(&s, i, &r) == 0); CHECK(r.time == 1000 + i * 60); }
	CHECK(lb_store_read(&s, s.oldest - 1, &r) < 0);
	/* power loss halfway through a record: it is reported damaged, and logging continues */
	fail_after = 9; r = (struct lb_record){ .time = 1 }; CHECK(lb_store_append(&s, &r)); fail_after = -1;
	CHECK(!lb_store_init(&t, &F) && t.head == 5001); CHECK(lb_store_read(&t, 5000, &r) == 1);
	r = (struct lb_record){ .time = 77 }; CHECK(!lb_store_append(&t, &r)); CHECK(!lb_store_read(&t, 5001, &r) && r.time == 77 && !bad);
	puts("store: all passed"); return 0;
}
