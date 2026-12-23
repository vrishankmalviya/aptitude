// Linked into every C++ program the page runs. It prints output line by line, reports exceptions that leave main(),
// explains undefined behaviour, and tracks new / delete so leaks, double deletes and writes past the end are caught.
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cxxabi.h>
#include <exception>
#include <new>
#include <typeinfo>

extern "C" { long desk_allocs, desk_live_blocks, desk_live_bytes; }

namespace {
constexpr std::uint32_t ALIVE = 0x5AFEB10C, DEAD = 0xDEADB10C;
constexpr unsigned char TAIL = 0xA7, POISON = 0xDD;
constexpr std::size_t HEAD = 16, GUARD = 8, KEEP = 512;
struct Head { std::size_t n; std::uint32_t mark, array; };
Head* kept[KEEP]; std::size_t next_slot;

[[noreturn]] void die(const char* why) { std::fflush(stdout); std::fprintf(stderr, "%s\n", why); std::_Exit(134); }
unsigned char* body(Head* h) { return reinterpret_cast<unsigned char*>(h) + HEAD; }
void still_poisoned(Head* h) { for (std::size_t i = 0; i < h->n; ++i) if (body(h)[i] != POISON) die("Use after free: something wrote to memory that had already been deleted."); }

void* take(std::size_t n, std::uint32_t array) {
  auto* h = static_cast<Head*>(std::malloc(n + HEAD + GUARD));
  if (!h) throw std::bad_alloc();
  *h = {n, ALIVE, array}; std::memset(body(h) + n, TAIL, GUARD);
  ++desk_allocs; ++desk_live_blocks; desk_live_bytes += static_cast<long>(n);
  return body(h);
}
void give_back(void* p, std::uint32_t array) {
  if (!p) return;
  auto* h = reinterpret_cast<Head*>(static_cast<unsigned char*>(p) - HEAD);
  if (h->mark == DEAD) die("Double delete: this memory was already freed.");
  if (h->mark != ALIVE) die("Bad delete: this pointer did not come from new.");
  if (h->array != array) die(array ? "Mismatch: allocated with new, freed with delete[]." : "Mismatch: allocated with new[], freed with delete.");
  for (std::size_t i = 0; i < GUARD; ++i) if (body(h)[h->n + i] != TAIL) die("Heap overflow: something wrote past the end of this block.");
  --desk_live_blocks; desk_live_bytes -= static_cast<long>(h->n); h->mark = DEAD;
  if (h->n > 65536) { std::free(h); return; }
  std::memset(p, POISON, h->n);
  if (Head* old = kept[next_slot]) { still_poisoned(old); old->mark = 0; std::free(old); }
  kept[next_slot] = h; next_slot = (next_slot + 1) % KEEP;
}
}

void* operator new(std::size_t n) { return take(n, 0); }
void* operator new[](std::size_t n) { return take(n, 1); }
void operator delete(void* p) noexcept { give_back(p, 0); }
void operator delete[](void* p) noexcept { give_back(p, 1); }
void operator delete(void* p, std::size_t) noexcept { give_back(p, 0); }
void operator delete[](void* p, std::size_t) noexcept { give_back(p, 1); }
void* operator new(std::size_t n, std::align_val_t a) {
  const auto al = static_cast<std::size_t>(a); void* p = std::aligned_alloc(al, (n + al - 1) / al * al);
  if (!p) throw std::bad_alloc();
  ++desk_allocs; ++desk_live_blocks; return p;
}
void operator delete(void* p, std::align_val_t) noexcept { if (p) { --desk_live_blocks; std::free(p); } }
void operator delete(void* p, std::size_t, std::align_val_t a) noexcept { operator delete(p, a); }

// libc++'s own safety checks: "path/vector:123: libc++ Hardening assertion n < size() failed: vector[] index out of bounds".
extern "C" [[noreturn]] void desk_assert(const char* m) noexcept {
  const char* why = std::strstr(m, "failed: ");
  std::fflush(stdout); std::fprintf(stderr, "Stopped by a library safety check: %s", why ? why + 8 : m); std::fputc('\n', stderr); std::_Exit(134);
}

// Undefined behaviour checks compiled into the learner's code end up here.
#define UB(name, text) \
  extern "C" [[noreturn]] void __ubsan_handle_##name##_minimal_abort() { die("Undefined behaviour: " text); } \
  extern "C" [[noreturn]] void __ubsan_handle_##name##_minimal() { die("Undefined behaviour: " text); }
UB(type_mismatch, "a null or misaligned pointer was used.")
UB(add_overflow, "a signed integer addition overflowed.")
UB(sub_overflow, "a signed integer subtraction overflowed.")
UB(mul_overflow, "a signed integer multiplication overflowed.")
UB(negate_overflow, "negating this value overflows.")
UB(divrem_overflow, "integer division by zero.")
UB(shift_out_of_bounds, "a shift by a negative amount or by too many bits.")
UB(out_of_bounds, "an array index is out of bounds.")
UB(local_out_of_bounds, "an array index is out of bounds.")
UB(builtin_unreachable, "code marked unreachable was reached.")
UB(missing_return, "a function that must return a value ended without return.")
UB(vla_bound_not_positive, "an array size is not positive.")
UB(float_cast_overflow, "this floating-point value does not fit the integer type.")
UB(pointer_overflow, "pointer arithmetic overflowed.")

extern "C" int __real___main_void();
extern "C" int __wrap___main_void() {
  std::setvbuf(stdout, nullptr, _IOLBF, 4096);
  const long blocks = desk_live_blocks, bytes = desk_live_bytes;
  try {
    const int code = __real___main_void();
    std::fflush(stdout);
    for (Head* h : kept) if (h) still_poisoned(h);
    if (const long left = desk_live_blocks - blocks; left > 0) std::fprintf(stderr, "Note: %ld block%s (%ld bytes) allocated with new %s never deleted.\n", left, left == 1 ? "" : "s", desk_live_bytes - bytes, left == 1 ? "was" : "were");
    return code;
  } catch (const std::exception& e) {
    std::fflush(stdout);
    int s = 0; char* n = abi::__cxa_demangle(typeid(e).name(), nullptr, nullptr, &s);
    std::fprintf(stderr, "terminate called after throwing an instance of '%s'\n  what():  %s\n", n ? n : typeid(e).name(), e.what());
  } catch (...) { std::fflush(stdout); std::fprintf(stderr, "terminate called after throwing something that is not a std::exception\n"); }
  std::_Exit(134);
}
