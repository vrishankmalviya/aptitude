// Linked into every program: flushes output line by line and reports exceptions that escape main().
#include <cstdio>
#include <cstdlib>
#include <cxxabi.h>
#include <exception>
#include <typeinfo>
extern "C" int __real___main_void();
extern "C" int __wrap___main_void() {
  setvbuf(stdout, nullptr, _IOLBF, 4096);
  try { return __real___main_void(); }
  catch (const std::exception& e) {
    fflush(stdout);
    int s = 0; char* n = abi::__cxa_demangle(typeid(e).name(), nullptr, nullptr, &s);
    fprintf(stderr, "terminate called after throwing an instance of '%s'\n  what():  %s\n", n ? n : typeid(e).name(), e.what());
  } catch (...) { fflush(stdout); fprintf(stderr, "terminate called after throwing something that is not a std::exception\n"); }
  _Exit(134);
}
