/* Unpacks MAXM86161 FIFO words: a 5-bit tag, then a 19-bit value, big-endian.
 * Tag 1 is the first LED of a sample and tag 2 the second (13 and 14 when the
 * picket-fence filter replaced a value). Anything else is not a reading.
 * SPDX-License-Identifier: Apache-2.0 */
#pragma once
#include <stdint.h>

static inline int ppg_unpack(const uint8_t *p, int words, int per, uint32_t *a, uint32_t *b)
{
	int out = 0, have_first = 0;

	for (int i = 0; i < words; i++, p += 3) {
		uint32_t w = (uint32_t)p[0] << 16 | (uint32_t)p[1] << 8 | p[2], v = w & 0x7FFFF;
		int tag = w >> 19;

		if (tag == 1 || tag == 13) {
			a[out] = v;
			have_first = per > 1;
			out += per == 1;
		} else if ((tag == 2 || tag == 14) && have_first) {
			b[out++] = v;
			have_first = 0;
		} else {
			have_first = 0;
		}
	}
	return out;
}
