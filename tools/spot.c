// The one slow part of the card finder of js/spot.js: a layer of a neural net, four numbers at a time. To make it again:
//   clang --target=wasm32 -Os -msimd128 -nostdlib -Wl,--no-entry -Wl,--import-memory -Wl,--strip-all -o spot.wasm tools/spot.c
// Its bytes go to the front of js/spot.bin.
//
// in: h rows of w places with ci numbers each. out: every s-th place, co numbers, a multiple of 8. k: looks at k by k places (1 or 3), zeros being
// beyond the rim. W: the weights in blocks of 16 outputs (the last may be 8), each by row, column and input. B: what is added. rest: what is below 0
// becomes 0.
#include <wasm_simd128.h>
#define MAC(a, at) a = wasm_f32x4_add(a, wasm_f32x4_mul(v, wasm_v128_load(at)))
__attribute__((export_name("layer"))) void layer(const float *in, int w, int h, int ci, float *out, int co, const float *W, const float *B, int k, int s, int rest) {
  const int r = k / 2, ow = (w + s - 1) / s, oh = (h + s - 1) / s;
  const v128_t zero = wasm_f32x4_const_splat(0), low = rest ? zero : wasm_f32x4_const_splat(-1e30f);
  for (int o = 0; o < co; o += 16) {
    const int wide = co - o >= 16 ? 16 : 8;
    const float *weights = W + o * k * k * ci, *b = B + o;
    for (int y = 0; y < oh; y++) for (int x = 0; x < ow; x++) {
      v128_t a0 = wasm_v128_load(b), a1 = wasm_v128_load(b + 4), a2 = zero, a3 = zero;
      if (wide == 16) { a2 = wasm_v128_load(b + 8); a3 = wasm_v128_load(b + 12); }
      for (int j = -r; j <= r; j++) {
        const int iy = y * s + j;
        if (iy < 0 || iy >= h) continue;
        for (int i = -r; i <= r; i++) {
          const int ix = x * s + i;
          if (ix < 0 || ix >= w) continue;
          const float *p = in + (iy * w + ix) * ci, *e = weights + ((j + r) * k + i + r) * ci * wide;
          if (wide == 16) for (int c = 0; c < ci; c++, e += 16) { const v128_t v = wasm_v128_load32_splat(p + c); MAC(a0, e); MAC(a1, e + 4); MAC(a2, e + 8); MAC(a3, e + 12); }
          else for (int c = 0; c < ci; c++, e += 8) { const v128_t v = wasm_v128_load32_splat(p + c); MAC(a0, e); MAC(a1, e + 4); }
        }
      }
      float *q = out + (y * ow + x) * co + o;
      wasm_v128_store(q, wasm_f32x4_pmax(low, a0)); wasm_v128_store(q + 4, wasm_f32x4_pmax(low, a1));
      if (wide == 16) { wasm_v128_store(q + 8, wasm_f32x4_pmax(low, a2)); wasm_v128_store(q + 12, wasm_f32x4_pmax(low, a3)); }
    }
  }
}
