// 実行の記録を取るときだけ、本文のプログラムに一緒につなぐ部品。
// ・出力をためずにすぐ書き出す  ・new / delete で確保した場所を表に残す
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <new>
extern "C" {
void* volatile dojo_live_addr[256];
unsigned long volatile dojo_live_size[256];
int volatile dojo_live_n = 0;
}
namespace {
struct Unbuffer { Unbuffer() { setvbuf(stdout, nullptr, _IONBF, 0); std::cout << std::unitbuf; } } unbuffer;
void* take(std::size_t n) {
  void* p = std::malloc(n ? n : 1);
  if (!p) throw std::bad_alloc();
  if (dojo_live_n < 256) { dojo_live_addr[dojo_live_n] = p; dojo_live_size[dojo_live_n] = n; dojo_live_n = dojo_live_n + 1; }
  return p;
}
void drop(void* p) {
  for (int i = 0; i < dojo_live_n; ++i)
    if (dojo_live_addr[i] == p) {
      int last = dojo_live_n - 1;
      for (int j = i; j < last; ++j) { dojo_live_addr[j] = dojo_live_addr[j + 1]; dojo_live_size[j] = dojo_live_size[j + 1]; }
      dojo_live_n = last;
      break;
    }
  // free はしない。解放した番地が使い回されると、図の上で別の物と区別できなくなるため
}
}  // namespace
void* operator new(std::size_t n) { return take(n); }
void* operator new[](std::size_t n) { return take(n); }
void operator delete(void* p) noexcept { drop(p); }
void operator delete[](void* p) noexcept { drop(p); }
void operator delete(void* p, std::size_t) noexcept { drop(p); }
void operator delete[](void* p, std::size_t) noexcept { drop(p); }
