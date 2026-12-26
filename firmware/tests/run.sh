#!/bin/sh
# Builds and runs the host tests. CC may be any C11 compiler, e.g. CC="python -m ziglang cc".
set -e
cd "$(dirname "$0")"; mkdir -p ../build; CC=${CC:-cc}
F="-std=gnu11 -O1 -Wall -Wextra -Werror"
$CC $F test_algo.c ../algo/algo.c -lm -o ../build/test_algo.exe & a=$!
$CC $F test_store.c ../algo/store.c ../algo/algo.c -lm -o ../build/test_store.exe & b=$!
$CC $F test_fifo.c -o ../build/test_fifo.exe
wait $a; wait $b
../build/test_fifo.exe; ../build/test_store.exe; ../build/test_algo.exe
