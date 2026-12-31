// 空（雲）と遠景の山を計算して画像の元データを書き出す。実行時に見た目へ色を付けるので、明るさ・濃さ・距離だけを持つ。
//   gcc -O3 -march=native -fopenmp tools/bake_sky.c -lm -o /tmp/bake && /tmp/bake <出力フォルダ>
// 太陽は方位 0（画像の中央）、高さ 38 度で固定。ゲーム側で太陽の方位に合わせて回す。
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
typedef struct { float x, y, z; } v3;
static inline float cl(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
static inline float ss(float a, float b, float v) { float t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float remap(float v, float a, float b, float c, float d) { return c + (v - a) / (b - a) * (d - c); }
static inline uint32_t hs(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
static inline float h3(int x, int y, int z, int s) { return hs((uint32_t)x * 73856093u ^ (uint32_t)y * 19349663u ^ (uint32_t)z * 83492791u ^ (uint32_t)s * 2654435761u) / 4294967296.f; }
static inline int md(int a, int n) { a %= n; return a < 0 ? a + n : a; }
// くり返しのある値ノイズとセルノイズ
static float vn(float x, float y, float z, int n, int s) {
  int i = floorf(x), j = floorf(y), k = floorf(z); float u = x - i, v = y - j, w = z - k; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); w = w * w * w * (w * (w * 6 - 15) + 10);
#define H(a, b, c) h3(md(i + a, n), md(j + b, n), md(k + c, n), s)
  return mixf(mixf(mixf(H(0,0,0), H(1,0,0), u), mixf(H(0,1,0), H(1,1,0), u), v), mixf(mixf(H(0,0,1), H(1,0,1), u), mixf(H(0,1,1), H(1,1,1), u), v), w);
}
static float wn(float x, float y, float z, int n, int s) {
  int i = floorf(x), j = floorf(y), k = floorf(z); float m = 9;
  for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) for (int c = -1; c < 2; c++) { int p = md(i + a, n), q = md(j + b, n), r = md(k + c, n); float dx = i + a + h3(p, q, r, s) - x, dy = j + b + h3(p, q, r, s + 1) - y, dz = k + c + h3(p, q, r, s + 2) - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
  return 1 - cl(sqrtf(m), 0, 1);
}
#define NB 128
#define ND 64
static float *B3, *D3;
static float tri(const float *t, int n, float x, float y, float z) {
  x -= floorf(x); y -= floorf(y); z -= floorf(z); x *= n; y *= n; z *= n; int i = x, j = y, k = z; float u = x - i, v = y - j, w = z - k; int i1 = (i + 1) & (n - 1), j1 = (j + 1) & (n - 1), k1 = (k + 1) & (n - 1); i &= n - 1; j &= n - 1; k &= n - 1;
#define A(a, b, c) t[((c) * n + (b)) * n + (a)]
  return mixf(mixf(mixf(A(i,j,k), A(i1,j,k), u), mixf(A(i,j1,k), A(i1,j1,k), u), v), mixf(mixf(A(i,j,k1), A(i1,j,k1), u), mixf(A(i,j1,k1), A(i1,j1,k1), u), v), w);
}
static void noises(void) {
  B3 = malloc(sizeof(float) * NB * NB * NB); D3 = malloc(sizeof(float) * ND * ND * ND);
#pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < NB; k++) for (int j = 0; j < NB; j++) for (int i = 0; i < NB; i++) {
    float x = i / (float)NB, y = j / (float)NB, z = k / (float)NB, p = 0, a = 0.5, t = 0; for (int o = 0; o < 5; o++) { int n = 4 << o; p += a * vn(x * n, y * n, z * n, n, 11 + o); t += a; a *= 0.55; } p /= t;
    float w = wn(x * 4, y * 4, z * 4, 4, 31) * 0.625 + wn(x * 8, y * 8, z * 8, 8, 41) * 0.25 + wn(x * 16, y * 16, z * 16, 16, 51) * 0.125; B3[(k * NB + j) * NB + i] = cl(remap(p, w - 1, 1, 0, 1), 0, 1);
  }
#pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < ND; k++) for (int j = 0; j < ND; j++) for (int i = 0; i < ND; i++) { float x = i / (float)ND, y = j / (float)ND, z = k / (float)ND; D3[(k * ND + j) * ND + i] = wn(x * 4, y * 4, z * 4, 4, 61) * 0.6 + wn(x * 8, y * 8, z * 8, 8, 71) * 0.27 + wn(x * 16, y * 16, z * 16, 16, 81) * 0.13; }
}
static float f2(float x, float y, int oct, int s) { float a = 0.5, r = 0, t = 0; for (int i = 0; i < oct; i++) { r += a * vn(x, y, 0.5, 4096, s + i); t += a; a *= 0.5; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; } return r / t; }

// ---- 雲 ----
static const float BASE = 1.2, TOP = 2.35; static float COV;
static float dens(v3 p, float h, int fine) { // 単位は km
  float f = (h - BASE) / (TOP - BASE); if (f <= 0 || f >= 1) return 0;
  float w = f2(p.x * 0.31 + 40, p.z * 0.31 + 40, 3, 5) * 0.72f + f2(p.x * 0.09 + 11, p.z * 0.09 + 70, 2, 8) * 0.28f, c = cl((w - COV) * 5.5f, 0, 1); if (c <= 0) return 0;
  float top = mixf(0.22, 1, c), prof = ss(0, 0.06, f) * (1 - ss(top * 0.45, top, f)); float b = tri(B3, NB, p.x * 0.33, h * 0.42, p.z * 0.33), d = remap(b, 1 - c * prof * 0.92, 1, 0, 1); if (d <= 0) return 0;
  if (fine) { float e = tri(D3, ND, p.x * 1.15, h * 1.3, p.z * 1.15), e2 = tri(D3, ND, p.x * 3.7, h * 4.1, p.z * 3.7); e = e * 0.7 + e2 * 0.3; e = mixf(1 - e, e, ss(0.0, 0.25, f)); d = remap(d, (1 - e) * 0.52, 1, 0, 1); }
  return cl(d, 0, 1) * ss(0, 0.2, f + 0.05);
}
static void clouds(const char *out, float cov, float cir, int W, int Hh) {
  COV = cov; uint8_t *im = malloc((size_t)W * Hh * 2); const float R = 6371, se = 38 * M_PI / 180; v3 L = { 0, sinf(se), cosf(se) };
#pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < Hh; j++) { float v = 1 - (j + 0.5f) / Hh, el = powf(v, 1.35f) * M_PI / 2, sy = sinf(el), cy = cosf(el);
    for (int i = 0; i < W; i++) {
      float az = ((i + 0.5f) / W - 0.5f) * 2 * M_PI; v3 d = { sinf(az) * cy, sy, cosf(az) * cy }; float mu = d.y * L.y + d.z * L.z;
#define SH(hh) (-R * sy + sqrtf(R * R * sy * sy + 2 * R * (hh) + (hh) * (hh)))
      float t0 = SH(BASE), t1 = SH(TOP); int n = 110; float far = t0 + fminf(t1 - t0, 14), dt = (far - t0) / n, T = 1, S = 0, Am = 0; float g1 = 0.72, g2 = -0.12;
      float ph = 0.72f * (1 - g1 * g1) / powf(1 + g1 * g1 - 2 * g1 * mu, 1.5f) * 0.16f + 0.55f * (1 - g2 * g2) / powf(1 + g2 * g2 - 2 * g2 * mu, 1.5f);
      float t = t0 + dt * h3(i, j, 0, 3);
      if (t0 < 95) for (int s = 0; s < n && T > 0.01; s++, t += dt) {
        v3 p = { d.x * t, d.y * t, d.z * t }; float h = d.y * t + t * t * cy * cy / (2 * R), q = dens(p, h, 1); if (q <= 0) continue; float sig = q * 17, tau = 0, st = 0.055; v3 lp = p; float lh = h;
        for (int k = 0; k < 6; k++) { lp.x += L.x * st; lp.y += L.y * st; lp.z += L.z * st; lh += L.y * st; tau += dens(lp, lh, k < 3) * 17 * st; st *= 1.6; }
        float be = expf(-tau) * 0.52f + expf(-tau * 0.38f) * 0.30f + expf(-tau * 0.13f) * 0.24f, pw = 1 - expf(-tau * 2 - sig * 0.06f) * 0.55f, f = (h - BASE) / (TOP - BASE), a = 1 - expf(-sig * dt); S += T * a * be * mixf(1, pw, 0.6) * ph * 2.05f; Am += T * a * (0.50f + 0.50f * ss(0, 0.8, f)); T *= 1 - a;
      }
      float al = 1 - T, lu = al > 1e-4 ? (S * 0.80f + Am * 0.36f) / al : 0;
      // 高い所の薄い筋雲
      if (cir > 0) { float tc = SH(8.5f), x = d.x * tc * 0.055f, z = d.z * tc * 0.055f, wx = f2(x * 0.7 + 3, z * 0.7, 3, 90) * 3; float a = f2(x * 1.1f + wx, z * 5.0f + wx * 1.4f, 6, 95), m = f2(x * 0.45f + 7, z * 0.45f + 2, 3, 99); float c = cl((a - 0.44f) * 2.4f, 0, 1) * ss(0.42f, 0.66f, m) * cir * ss(0.02f, 0.2f, sy); c *= 0.8f; float o = 1 - (1 - al) * (1 - c); if (o > 1e-4) lu = (lu * al + (0.86f + 0.2f * powf(cl(mu, 0, 1), 6)) * c * (1 - al)) / o; al = o; }
      im[j * W + i] = cl(lu * 0.72f, 0, 1) * 255 + 0.5f; im[(Hh + j) * W + i] = cl(al, 0, 1) * 255 + 0.5f;
    } }
  FILE *f = fopen(out, "wb"); fwrite(im, 1, (size_t)W * Hh * 2, f); fclose(f); free(im);
}

// ---- 山 ----。まわり 1.2〜26km を、手前から順に見えた分だけ塗る
static float ridge(float x, float y, int oct, int s) { float a = 0.5, r = 0, w = 1; for (int i = 0; i < oct; i++) { float n = 1 - fabsf(vn(x, y, 0.5, 4096, s + i) * 2 - 1); n *= n * w; w = cl(n * 1.7f, 0, 1); r += n * a; a *= 0.52f; float t = x * 1.62f + y * 1.18f + 5.2f; y = -x * 1.18f + y * 1.62f + 1.7f; x = t; } return r; }
static float ground(float x, float z, float r) { // 高さ m
  float wx = f2(x / 1900 + 60, z / 1900 + 60, 3, 200) - 0.5f, wz = f2(x / 1900 + 90, z / 1900 + 20, 3, 210) - 0.5f; float X = x + wx * 900, Z = z + wz * 900;
  float a = atan2f(x, z), gate = 0.62f + 0.38f * sinf(a * 2 + 0.6f) * sinf(a * 3 + 2.1f), near = ss(1200, 2300, r) * (1 - ss(2600, 5200, r) * 0.4f), mid = ss(2400, 6500, r), far = ss(8500, 17000, r);
  return near * (18 + 128 * gate * powf(ridge(X / 1500 + 30, Z / 1500 + 30, 6, 220), 1.15f)) + mid * (120 + 560 * ridge(X / 4600 + 10, Z / 4600 + 14, 8, 240)) * (0.75f + 0.25f * gate) + far * 1350 * powf(ridge(X / 11000 + 21, Z / 11000 + 5, 9, 260), 1.2f);
}
static float canopy(float x, float z, float r) { // 樹冠のふくらみ
  if (r > 6500) return 0; float k = 1 - ss(3000, 6500, r), q = 0; for (int o = 0; o < 2; o++) { float s = o ? 6.5f : 11.f; int i = floorf(x / s), j = floorf(z / s); for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { float h = h3(i + a, j + b, o, 300), dx = (i + a + 0.2f + 0.6f * h3(i + a, j + b, o, 301)) * s - x, dz = (j + b + 0.2f + 0.6f * h3(i + a, j + b, o, 302)) * s - z, d2 = (dx * dx + dz * dz) / (s * s * 0.52f), v = (o ? 5 : 8) + h * (h > 0.72f ? 12 : 7); if (d2 < 1) { v *= sqrtf(1 - d2); if (v > q) q = v; } } } return q * k;
}
static void hills(const char *out, int W, int H, float e0, float e1) {
  const int SX = 2, SY = 2; int w = W * SX, h = H * SY; float *Lq = calloc((size_t)w * h, 4), *Dq = calloc((size_t)w * h, 4), *Mq = calloc((size_t)w * h, 4); const float se = 38 * M_PI / 180; v3 S = { 0, sinf(se), cosf(se) };
#pragma omp parallel for schedule(dynamic, 8)
  for (int i = 0; i < w; i++) {
    float az = ((i + 0.5f) / w - 0.5f) * 2 * M_PI, sx = sinf(az), cz = cosf(az); int top = h; float r = 1250;
    while (r < 26000 && top > 0) {
      float x = sx * r, z = cz * r, g = ground(x, z, r), c = canopy(x, z, r), y = g + c - 3, el = atan2f(y - r * r / 1.7e7f * 1.0f, r) * 180 / M_PI; int row = h - 1 - (int)floorf((el - e0) / (e1 - e0) * h); if (row < 0) row = 0;
      if (row < top) {
        float e = fmaxf(1.2f, r * 0.0011f), gx = (ground(x + e, z, r) + canopy(x + e, z, r) - g - c) / e, gz = (ground(x, z + e, r) + canopy(x, z + e, r) - g - c) / e, n = 1 / sqrtf(1 + gx * gx + gz * gz); float nl = cl((-gx * S.x + S.y - gz * S.z) * n, 0, 1);
        float ge = 60 + r * 0.01f, bx = (ground(x + ge, z, r) - g) / ge, bz = (ground(x, z + ge, r) - g) / ge, bn = 1 / sqrtf(1 + bx * bx + bz * bz), big = cl((S.y - bz * S.z) * bn, 0, 1); float ao = r < 6500 ? mixf(1, 0.30f + 0.70f * cl(c / 11, 0, 1), 1 - ss(3000, 6500, r)) : 1; float tone = h3(floorf(x / 11), floorf(z / 11), 0, 320);
        float l = (0.20f + 0.80f * mixf(nl, big, ss(1500, 6000, r) * 0.6f)) * ao * (0.86f + 0.28f * tone * (1 - ss(2000, 6000, r)) + 0.0f), slope = sqrtf(bx * bx + bz * bz), rock = ss(0.55f, 0.9f, slope) * ss(500, 1100, g) + ss(1000, 1500, g) * 0.6f;
        for (int q = row; q < top; q++) { Lq[(size_t)q * w + i] = l; Dq[(size_t)q * w + i] = cl(logf(r / 1200) / logf(26000.f / 1200), 0, 1); Mq[(size_t)q * w + i] = cl(rock, 0, 1); } top = row;
      }
      r *= 1 + (r < 3000 ? 0.0011f : 0.0016f);
    }
  }
  // 明るさ / 距離 / 覆い / 岩 を縦に積む（不透明度は細かい縁のため縮小時に平均する）
  uint8_t *im = calloc((size_t)W * H * 4, 1);
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) { float l = 0, d = 0, m = 0; int n = 0; for (int b = 0; b < SY; b++) for (int a = 0; a < SX; a++) { size_t q = (size_t)(j * SY + b) * w + i * SX + a; if (Dq[q] > 0) { l += Lq[q]; d += Dq[q]; m += Mq[q]; n++; } } if (n) { l /= n; d /= n; m /= n; } im[(size_t)j * W + i] = cl(l, 0, 1) * 255; im[(size_t)(H + j) * W + i] = d * 255; im[(size_t)(2 * H + j) * W + i] = n * 255 / (SX * SY); im[(size_t)(3 * H + j) * W + i] = m * 255; }
  FILE *f = fopen(out, "wb"); fwrite(im, 1, (size_t)W * H * 4, f); fclose(f);
}
int main(int c, char **v) {
  char p[500]; noises(); int s = c > 2 ? atoi(v[2]) : 1;
  snprintf(p, 500, "%s/sky1.raw", v[1]); clouds(p, 0.535, 0.4, 4096 / s, 1024 / s);
  snprintf(p, 500, "%s/sky2.raw", v[1]); clouds(p, 0.645, 0.95, 4096 / s, 1024 / s);
  snprintf(p, 500, "%s/hill.raw", v[1]); hills(p, 8192 / s, 352 / s, -0.4, 8.4); return 0;
}
