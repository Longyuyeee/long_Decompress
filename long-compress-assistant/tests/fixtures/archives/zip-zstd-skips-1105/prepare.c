// Generate only the supplementary frames, with the upstream libzstd writer.
#define ZSTD_STATIC_LINKING_ONLY
#include <zstd.h>
#include <stdio.h>
#include <string.h>

int main(int argc, char **argv) {
    static const unsigned char payload[] = "index\0PK\003\004PK\007\010\x28\xb5\x2f\xfd\x50\x2a\x4d\x18";
    unsigned char buffer[128], check[128];
    if (argc != 2) return 1;
    FILE *out = fopen(argv[1], "wb");
    if (!out) return 2;
    for (unsigned tag = 0; tag < 16; ++tag) {
        size_t n = tag ? sizeof(payload) - 1 : 0;
        size_t size = ZSTD_writeSkippableFrame(buffer, sizeof(buffer), payload, n, tag);
        unsigned actual = 16;
        if (size != n + 8 || ZSTD_readSkippableFrame(check, sizeof(check), &actual, buffer, size) != n ||
            actual != tag || memcmp(payload, check, n) || fwrite(buffer, 1, size, out) != size) return 3;
    }
    printf("libzstd %s, 16 skippable frames\n", ZSTD_versionString());
    return fclose(out) != 0;
}
