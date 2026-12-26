/* Sensor FIFO unpacking: tags, realignment and values. */
#include "../algo/fifo.h"
#include <stdio.h>
#define CHECK(c) do { if (!(c)) { printf("FAIL line %d: %s\n", __LINE__, #c); return 1; } } while (0)
static uint8_t buf[64 * 3]; static int n;
static void put(int tag, uint32_t v) { uint32_t w = (uint32_t)tag << 19 | v; buf[n++] = w >> 16; buf[n++] = w >> 8; buf[n++] = w; }
int main(void)
{
	uint32_t a[64], b[64];
	put(1, 0); put(1, 0x7FFFF); put(30, 5); put(13, 1234); /* green; 30 = FIFO was empty */
	CHECK(ppg_unpack(buf, n / 3, 1, a, b) == 3 && a[0] == 0 && a[1] == 0x7FFFF && a[2] == 1234);
	n = 0; put(2, 9); put(1, 10); put(2, 20); put(1, 11); put(1, 12); put(2, 22); put(14, 7); put(1, 13); /* starts mid-pair, loses one, ends mid-pair */
	CHECK(ppg_unpack(buf, n / 3, 2, a, b) == 2 && a[0] == 10 && b[0] == 20 && a[1] == 12 && b[1] == 22);
	CHECK(ppg_unpack(buf, 0, 2, a, b) == 0);
	puts("fifo: all passed"); return 0;
}
