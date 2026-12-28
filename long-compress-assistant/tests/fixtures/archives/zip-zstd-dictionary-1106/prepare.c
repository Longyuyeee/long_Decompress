/* Reproducible input and independent round trip, libzstd 1.5.7 C API. */
#define _CRT_SECURE_NO_WARNINGS
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "zdict.h"
#include "zstd.h"

#define CHECK(x) do { if (!(x)) { fprintf(stderr, "check failed at %d\n", __LINE__); exit(1); } } while (0)
static size_t train(void *dict, const char *series) {
    char samples[512 * 160];
    size_t sizes[512], n = 0;
    for (int i = 0; i < 512; ++i) {
        sizes[i] = sprintf(samples + n,
            "%s reference=ORD-%06d region=hub-%02d date=2025-10-%02d items=%d status=dispatched batch=%03d\n",
            series, i * 712 % 100003, i % 23, i % 30 + 1, i % 7 + 1, i / 3);
        n += sizes[i];
    }
    size_t len = ZDICT_trainFromBuffer(dict, 4096, samples, sizes, 512);
    CHECK(!ZDICT_isError(len));
    return len;
}

static void save(const char *folder, const char *name, const void *data, size_t len) {
    char path[1024];
    sprintf(path, "%s/%s", folder, name);
    FILE *out = fopen(path, "wb");
    CHECK(out && fwrite(data, 1, len, out) == len && fclose(out) == 0);
}

int main(int argc, char **argv) {
    char correct[4096], wrong[4096], frame[1024], result[1024];
    const char text[] = "shipment reference=ORD-931751 region=hub-09 date=2025-10-25 items=3 status=dispatched batch=182\n";
    const size_t len = sizeof(text) - 1;
    size_t a = train(correct, "shipment"), b = train(wrong, "delivery");
    ZSTD_CCtx *cc = ZSTD_createCCtx();
    ZSTD_DCtx *dc = ZSTD_createDCtx();
    CHECK(argc == 2 && cc && dc);
    size_t c = ZSTD_compress_usingDict(cc, frame, sizeof(frame), text, len, correct, a, 5);
    CHECK(!ZSTD_isError(c));
    unsigned id = ZSTD_getDictID_fromFrame(frame, c);
    CHECK(id && id == ZSTD_getDictID_fromDict(correct, a) && id != ZSTD_getDictID_fromDict(wrong, b));
    CHECK(ZSTD_isError(ZSTD_decompressDCtx(dc, result, sizeof(result), frame, c)));
    CHECK(ZSTD_isError(ZSTD_decompress_usingDict(dc, result, sizeof(result), frame, c, wrong, b)));
    CHECK(ZSTD_decompress_usingDict(dc, result, sizeof(result), frame, c, correct, a) == len);
    CHECK(memcmp(text, result, len) == 0);
    printf("libzstd %s id=%u other=%u frame=%zu source=%zu\n", ZSTD_versionString(), id, ZSTD_getDictID_fromDict(wrong, b), c, len);
    save(argv[1], "orders.dict", correct, a);
    save(argv[1], "other.dict", wrong, b);
    save(argv[1], "order.bin", text, len);
    save(argv[1], "order.zst", frame, c);
    size_t second = ZSTD_compress_usingDict(cc, frame, sizeof(frame), text, len, wrong, b, 5);
    CHECK(!ZSTD_isError(second) && ZSTD_getDictID_fromFrame(frame, second) == ZSTD_getDictID_fromDict(wrong, b));
    CHECK(ZSTD_decompress_usingDict(dc, result, sizeof(result), frame, second, wrong, b) == len);
    CHECK(memcmp(text, result, len) == 0);
    save(argv[1], "second.zst", frame, second);
    ZSTD_freeCCtx(cc);
    ZSTD_freeDCtx(dc);
    return 0;
}
