// The sums behind js/onecard.js, for processors that do eight at once. The same as the plain functions there, which are used where this
// cannot run; test/onecard.test.mjs compares the two. Built by tools/kernel.mjs into js/kernel.js.
//
// It works on arrays that JavaScript puts into the memory, and keeps only small tables of its own.
#include <wasm_simd128.h>
#define OUT(name) __attribute__((export_name(#name))) name
typedef signed char i8; typedef unsigned char u8; typedef short i16; typedef int i32; typedef unsigned u32;
enum { GX = 32, GY = 48, PX = 8, PY = 12, PIECES = PX * PY, AROUND = 6, NUMBERS = 1152, BLOCK = 4096 };

// Tables that JavaScript fills in: logarithms of brightness, 1 / n, the patterns of a piece, the 256 typical pieces, what a likeness is worth,
// in which row of that each typical piece is, and from which strength on a piece of the photo is in the next part of it.
static float LOG[4097], PART[400], PATTERN[64 * 8], TYPICAL[256 * 8], WORTH[2048], FAINT[1], STEPS[8]; static i32 KIND[256];
void *OUT(table)(int k) { return k == 0 ? (void *)LOG : k == 1 ? PART : k == 2 ? PATTERN : k == 3 ? TYPICAL : k == 4 ? WORTH : k == 5 ? (void *)KIND : k == 6 ? FAINT : STEPS; }

// ---------- the first look ----------
// The looks most like two prints at once, as pairs of score and number. first: the numbers of n looks, one column after the other. A sum never
// outgrows 16 bits, because all prints are only so long. The bar rises with what was found, so that hardly anything has to be kept.
static i16 sum[2][BLOCK + 8]; static i32 count[2][1024];
void OUT(scan)(const i8 *first, int n, int D, const i16 *q, int want, int room, i32 *list, i32 *len) {
  int bar[2] = { 1, 1 }, kept[2] = { 0, 0 };
  for (int t = 0; t < 2; t++) { len[t] = 0; for (int i = 0; i < 1024; i++) count[t][i] = 0; }
  for (int s = 0; s < n; s += BLOCK) {
    const int m = n - s < BLOCK ? n - s : BLOCK;
    for (int t = 0; t < 2; t++) for (int i = 0; i < m; i += 8) wasm_v128_store(sum[t] + i, wasm_i16x8_splat(0));
    for (int d = 0; d < D; d += 8) {
      const i8 *c = first + (long)d * n + s; v128_t a[8], b[8];
      for (int k = 0; k < 8; k++) { a[k] = wasm_i16x8_splat(q[d + k]); b[k] = wasm_i16x8_splat(q[D + d + k]); }
      for (int i = 0; i < m; i += 8) {
        v128_t x = wasm_v128_load(sum[0] + i), y = wasm_v128_load(sum[1] + i);
        #pragma clang loop unroll(full)
        for (int k = 0; k < 8; k++) { const v128_t v = wasm_i16x8_load8x8(c + (long)k * n + i); x = wasm_i16x8_add(x, wasm_i16x8_mul(v, a[k])); y = wasm_i16x8_add(y, wasm_i16x8_mul(v, b[k])); }
        wasm_v128_store(sum[0] + i, x); wasm_v128_store(sum[1] + i, y);
      }
    }
    for (int t = 0; t < 2; t++) {
      i32 *l = list + (long)t * room * 2; v128_t h = wasm_i16x8_splat(bar[t] * 32 - 1);
      for (int i = 0; i < m; i += 8) {
        if (!wasm_v128_any_true(wasm_i16x8_gt(wasm_v128_load(sum[t] + i), h))) continue;
        for (int j = i; j < i + 8 && j < m; j++) {
          const int v = sum[t][j]; if (v >> 5 < bar[t]) continue;
          if (len[t] == room) { int k = 0; for (int e = 0; e < room; e++) if (l[2 * e] >> 5 >= bar[t]) { l[2 * k] = l[2 * e]; l[2 * k++ + 1] = l[2 * e + 1]; } if (k == room) { kept[t] -= count[t][bar[t]++]; j--; continue; } len[t] = k; }
          l[2 * len[t]] = v; l[2 * len[t]++ + 1] = s + j; count[t][v >> 5]++; kept[t]++;
          while (kept[t] - count[t][bar[t]] >= want) kept[t] -= count[t][bar[t]++];
        }
        h = wasm_i16x8_splat(bar[t] * 32 - 1);
      }
    }
  }
  for (int t = 0; t < 2; t++) { i32 *l = list + (long)t * room * 2; int k = 0; for (int e = 0; e < len[t]; e++) if (l[2 * e] >> 5 >= bar[t]) { l[2 * k] = l[2 * e]; l[2 * k++ + 1] = l[2 * e + 1]; } len[t] = k; }
}
// The short print before it is brought to length: what x says, by W (D numbers for each of x).
void OUT(shorten)(const float *x, const float *W, int D, float *out) {
  for (int d = 0; d < D; d += 16) {
    v128_t a = wasm_f32x4_splat(0), b = a, c = a, e = a; const float *w = W + d;
    for (int i = 0; i < NUMBERS; i++, w += D) { const v128_t v = wasm_v128_load32_splat(x + i); a = wasm_f32x4_add(a, wasm_f32x4_mul(v, wasm_v128_load(w))); b = wasm_f32x4_add(b, wasm_f32x4_mul(v, wasm_v128_load(w + 4))); c = wasm_f32x4_add(c, wasm_f32x4_mul(v, wasm_v128_load(w + 8))); e = wasm_f32x4_add(e, wasm_f32x4_mul(v, wasm_v128_load(w + 12))); }
    wasm_v128_store(out + d, a); wasm_v128_store(out + d + 4, b); wasm_v128_store(out + d + 8, c); wasm_v128_store(out + d + 12, e);
  }
}

// ---------- the photo ----------
// The card straightened: see straighten in js/onecard.js. px: a part of the photo, w by h pixels. M: from mm on the card to it.
void OUT(straighten)(const u32 *px, int w, int h, const double *M, const i32 *cuts, const i8 *rows, int wide, int tall, double ppm, double rim, i32 *light, i32 *colours) {
  const int line = wide + 1, mx = (w - 1) * 65536 - 1, my = (h - 1) * 65536 - 1; const v128_t grey = wasm_i16x8_make(77, 151, 28, 0, 77, 151, 28, 0), full = wasm_i16x8_splat(256);
  for (int y = 0; y < tall; y++) {
    const double Y = (y + .5) / ppm - rim, U = M[1] * Y + M[2], V = M[4] * Y + M[5], Z = M[7] * Y + M[8]; double X = (cuts[0] + .5) / ppm - rim, z = 1 / (M[6] * X + Z), u = ((M[0] * X + U) * z - .5) * 65536, v = ((M[3] * X + V) * z - .5) * 65536;
    i32 *o = light + (y + 1) * line + 1; const i32 *up = o - line; i32 all = 0;
    for (int c = 0; c < 18; c++) {
      const int n = cuts[c + 1] - cuts[c]; X = (cuts[c + 1] + .5) / ppm - rim; z = 1 / (M[6] * X + Z);
      const double u1 = ((M[0] * X + U) * z - .5) * 65536, v1 = ((M[3] * X + V) * z - .5) * 65536; const int du = (int)((u1 - u) / n), dv = (int)((v1 - v) / n); int fu = (int)u, fv = (int)v; v128_t rgb = wasm_i32x4_splat(0);
      for (int i = 0; i < n; i++, fu += du, fv += dv) {
        const int x = fu < 0 ? 0 : fu > mx ? mx : fu, y = fv < 0 ? 0 : fv > my ? my : fv; const u32 *p = px + (y >> 16) * w + (x >> 16);
        // Four pixels, two next to each other in a row: first between the rows, then between the two that are left. Colours in 1/256.
        const v128_t e = wasm_i16x8_splat(y >> 8 & 255), a = wasm_i16x8_splat(x >> 8 & 255), s = wasm_i16x8_add(wasm_i16x8_mul(wasm_u16x8_load8x8(p), wasm_i16x8_sub(full, e)), wasm_i16x8_mul(wasm_u16x8_load8x8(p + w), e));
        const v128_t one = wasm_u32x4_shr(wasm_i32x4_add(wasm_u32x4_extmul_low_u16x8(s, wasm_i16x8_sub(full, a)), wasm_u32x4_extmul_high_u16x8(s, a)), 8); rgb = wasm_i32x4_add(rgb, one);
        const v128_t l = wasm_i32x4_dot_i16x8(wasm_i16x8_narrow_i32x4(wasm_u32x4_shr(one, 1), one), grey); all += (wasm_i32x4_extract_lane(l, 0) + wasm_i32x4_extract_lane(l, 1)) >> 11; *o++ = *up++ + all;
      }
      if (c && c < 17 && rows[y] >= 0) { i32 *q = colours + (rows[y] * 16 + c - 1) * 4; wasm_v128_store(q, wasm_i32x4_add(wasm_v128_load(q), rgb)); }
      u = u1; v = v1;
    }
  }
}

// ---------- the closer look ----------
// The pattern of every piece of a card: see seen in js/onecard.js. (x0, y0): the middle of the first cell; a, b: from there to the next one across and down.
static float cells[GY][GX], sums[GY + 1][GX + 1], flat[GY + 4][GX + 4];
void OUT(seen)(const i32 *light, int wide, int tall, double x0, double y0, double ax, double ay, double bx, double by, double hx, double hy, int parts, float *u, i32 *row, float *bare) {
  const int line = wide + 1; const v128_t zero = wasm_i32x4_splat(0), one = wasm_i32x4_splat(1), w0 = wasm_i32x4_splat(wide), h0 = wasm_i32x4_splat(tall), w1 = wasm_i32x4_splat(wide - 1), h1 = wasm_i32x4_splat(tall - 1), across = wasm_i32x4_splat(line);
  const v128_t HX = wasm_i32x4_splat((int)(hx * 65536)), HY = wasm_i32x4_splat((int)(hy * 65536)), dx = wasm_i32x4_splat((int)(ax * 262144)), dy = wasm_i32x4_splat((int)(ay * 262144)), half = wasm_f32x4_splat(.5f);
  for (int j = 0; j < GY; j++) {
    const double x = (x0 + j * bx) * 65536, y = (y0 + j * by) * 65536, a = ax * 65536, b = ay * 65536; float t = 0;
    v128_t X = wasm_i32x4_make((int)x, (int)(x + a), (int)(x + 2 * a), (int)(x + 3 * a)), Y = wasm_i32x4_make((int)y, (int)(y + b), (int)(y + 2 * b), (int)(y + 3 * b));   // in 1/65536
    for (int i = 0; i < GX; i += 4, X = wasm_i32x4_add(X, dx), Y = wasm_i32x4_add(Y, dy)) {
      const v128_t xa = wasm_i32x4_max(zero, wasm_i32x4_min(w1, wasm_i32x4_shr(wasm_i32x4_sub(X, HX), 16))), ya = wasm_i32x4_max(zero, wasm_i32x4_min(h1, wasm_i32x4_shr(wasm_i32x4_sub(Y, HY), 16)));
      const v128_t xb = wasm_i32x4_max(wasm_i32x4_add(xa, one), wasm_i32x4_min(w0, wasm_i32x4_shr(wasm_i32x4_add(X, HX), 16))), yb = wasm_i32x4_max(wasm_i32x4_add(ya, one), wasm_i32x4_min(h0, wasm_i32x4_shr(wasm_i32x4_add(Y, HY), 16)));
      const v128_t A = wasm_i32x4_mul(ya, across), B = wasm_i32x4_mul(yb, across), p = wasm_i32x4_add(A, xa), q = wasm_i32x4_add(A, xb), r = wasm_i32x4_add(B, xa), s = wasm_i32x4_add(B, xb), n = wasm_i32x4_mul(wasm_i32x4_sub(xb, xa), wasm_i32x4_sub(yb, ya));
      #define AT(v, k) light[wasm_i32x4_extract_lane(v, k)]
      #define BOX(k) AT(s, k) - AT(q, k) - AT(r, k) + AT(p, k)
      const v128_t v = wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_add(wasm_f32x4_div(wasm_f32x4_convert_i32x4(wasm_i32x4_make(BOX(0), BOX(1), BOX(2), BOX(3))), wasm_f32x4_convert_i32x4(n)), half));
      #define CELL(k) { const float f = LOG[wasm_i32x4_extract_lane(v, k)]; cells[j][i + k] = f; t += f; sums[j + 1][i + k + 1] = sums[j][i + k + 1] + t; }
      CELL(0) CELL(1) CELL(2) CELL(3)
    }
  }
  for (int y = 0; y < GY; y++) {
    const int ya = y > AROUND ? y - AROUND : 0, yb = y + AROUND < GY ? y + AROUND + 1 : GY; float *f = flat[y + 2] + 2; const float *a = sums[ya], *b = sums[yb];
    for (int x = 0; x < AROUND; x++) { f[x] = cells[y][x] - (b[x + AROUND + 1] - a[x + AROUND + 1]) * PART[(yb - ya) * (x + AROUND + 1)]; const int z = GX - 1 - x; f[z] = cells[y][z] - (b[GX] - a[GX] - b[z - AROUND] + a[z - AROUND]) * PART[(yb - ya) * (x + AROUND + 1)]; }
    const v128_t k = wasm_f32x4_splat(PART[(yb - ya) * (2 * AROUND + 1)]);
    for (int x = AROUND; x < GX - AROUND; x += 4) wasm_v128_store(f + x, wasm_f32x4_sub(wasm_v128_load(cells[y] + x), wasm_f32x4_mul(k, wasm_f32x4_add(wasm_f32x4_sub(wasm_v128_load(b + x + AROUND + 1), wasm_v128_load(a + x + AROUND + 1)), wasm_f32x4_sub(wasm_v128_load(a + x - AROUND), wasm_v128_load(b + x - AROUND))))));
    f[-2] = f[-1] = f[0]; f[GX] = f[GX + 1] = f[GX - 1];                  // the edge stands in for what is beyond it
  }
  for (int x = 0; x < GX + 4; x++) { flat[0][x] = flat[1][x] = flat[2][x]; flat[GY + 2][x] = flat[GY + 3][x] = flat[GY + 1][x]; }
  for (int q = 0; q < PIECES; q++, u += 8) {
    v128_t a = wasm_f32x4_splat(0), b = a, l = a; const float *p = PATTERN;
    for (int j = 0; j < 8; j++) {
      const float *f = flat[q / PX * 4 + j] + q % PX * 4; const v128_t r = wasm_v128_load(f), s = wasm_v128_load(f + 4); l = wasm_f32x4_add(l, wasm_f32x4_add(wasm_f32x4_mul(r, r), wasm_f32x4_mul(s, s)));
      #pragma clang loop unroll(full)
      for (int i = 0; i < 8; i++, p += 8) { const v128_t v = wasm_v128_load32_splat(f + i); a = wasm_f32x4_add(a, wasm_f32x4_mul(v, wasm_v128_load(p))); b = wasm_f32x4_add(b, wasm_f32x4_mul(v, wasm_v128_load(p + 4))); }
    }
    #define SUM(v) (wasm_f32x4_extract_lane(v, 0) + wasm_f32x4_extract_lane(v, 1) + wasm_f32x4_extract_lane(v, 2) + wasm_f32x4_extract_lane(v, 3))
    const float e = 1 / (__builtin_sqrtf(SUM(l)) + .5f); const v128_t aa = wasm_f32x4_add(wasm_f32x4_mul(a, a), wasm_f32x4_mul(b, b)); const float s = e * __builtin_sqrtf(SUM(aa)), k = e / (s + FAINT[0]);
    wasm_v128_store(u, wasm_f32x4_mul(a, wasm_f32x4_splat(k))); wasm_v128_store(u + 4, wasm_f32x4_mul(b, wasm_f32x4_splat(k))); bare[q] = 1 / k;
    int c = 0; while (c < parts - 1 && s >= STEPS[c]) c++; row[q] = c * parts * 40;
  }
}
// How many points each of m looks gets: see points in js/onecard.js. close: the 96 codes of every look.
void OUT(rate)(const float *u, const i32 *row, const u8 *close, const i32 *looks, int m, float *out) {
  for (int n = 0; n < m; n++) {
    const u8 *c = close + (long)looks[n] * PIECES; const float *v = u; float t = 0;
    for (int q = 0; q < PIECES; q++, v += 8) {
      const float *w = TYPICAL + c[q] * 8; const v128_t s = wasm_f32x4_add(wasm_f32x4_mul(wasm_v128_load(v), wasm_v128_load(w)), wasm_f32x4_mul(wasm_v128_load(v + 4), wasm_v128_load(w + 4)));
      int b = (int)((SUM(s) + 1) * 20); b = b < 0 ? 0 : b > 39 ? 39 : b; t += WORTH[row[q] + KIND[c[q]] + b];
    }
    out[n] = t;
  }
}
