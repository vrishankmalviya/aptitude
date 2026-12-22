/* The headers every C++ run starts from, and the small checking library behind the Check button. */
export const HEADERS = ['algorithm', 'array', 'atomic', 'bit', 'bitset', 'charconv', 'chrono', 'cmath', 'compare', 'concepts', 'cstdint', 'cstdio', 'cstdlib', 'cstring', 'deque', 'expected', 'format', 'functional', 'iomanip', 'iostream', 'iterator', 'limits', 'list', 'map', 'memory', 'mutex', 'new', 'numeric', 'optional', 'queue', 'random', 'ranges', 'set', 'span', 'sstream', 'stack', 'stdexcept', 'string', 'string_view', 'tuple', 'type_traits', 'unordered_map', 'unordered_set', 'utility', 'variant', 'vector'];
const CHECK = String.raw`
extern "C" { extern long desk_allocs, desk_live_blocks, desk_live_bytes; }
namespace desk {
inline long allocs() { return desk_allocs; }
inline long live_blocks() { return desk_live_blocks; }
struct Verdict { bool ok; std::string got, want; };
template <class T> std::string show(const T& v);
template <class T> concept Range = requires(const T& t) { std::begin(t); std::end(t); } && !std::is_convertible_v<const T&, std::string_view>;
template <class T> concept Printable = requires(std::ostream& o, const T& t) { o << t; };
template <class T> struct is_pair : std::false_type {}; template <class A, class B> struct is_pair<std::pair<A, B>> : std::true_type {};
template <class T> struct is_tuple : std::false_type {}; template <class... A> struct is_tuple<std::tuple<A...>> : std::true_type {};
template <class T> struct is_optional : std::false_type {}; template <class A> struct is_optional<std::optional<A>> : std::true_type {};
template <class T> std::string show(const T& v) {
  if constexpr (std::is_same_v<T, bool>) return v ? "true" : "false";
  else if constexpr (std::is_same_v<T, char>) return std::string("'") + v + "'";
  else if constexpr (std::is_convertible_v<const T&, std::string_view>) return '"' + std::string(std::string_view(v)) + '"';
  else if constexpr (std::is_floating_point_v<T>) { char b[64]; std::snprintf(b, sizeof b, "%.10g", double(v)); return b; }
  else if constexpr (std::is_integral_v<T>) return std::to_string(v);
  else if constexpr (std::is_same_v<T, std::nullopt_t>) return "nullopt";
  else if constexpr (is_optional<T>::value) return v ? show(*v) : "nullopt";
  else if constexpr (is_pair<T>::value) return "{" + show(v.first) + ", " + show(v.second) + "}";
  else if constexpr (is_tuple<T>::value) { std::string s = "{"; std::apply([&](const auto&... x) { ((s += (s.size() > 1 ? ", " : "") + show(x)), ...); }, v); return s + "}"; }
  else if constexpr (Range<T>) { std::string s = "{"; int n = 0; for (const auto& x : v) { if (n) s += ", "; if (n++ == 40) { s += "..."; break; } s += show(static_cast<std::remove_cvref_t<decltype(x)>>(x)); } return s + "}"; }
  else if constexpr (std::is_enum_v<T>) return std::to_string(static_cast<long long>(v));
  else if constexpr (Printable<T>) { std::ostringstream o; o << v; return o.str(); }
  else return "(a value that cannot be printed)";
}
template <class A, class B> bool same(const A& a, const B& b) {
  if constexpr (std::is_arithmetic_v<A> && std::is_arithmetic_v<B>) {
    if constexpr (std::is_floating_point_v<A> || std::is_floating_point_v<B>) { double x = double(a), y = double(b); if (std::isnan(x) || std::isnan(y)) return std::isnan(x) && std::isnan(y); return x == y || std::fabs(x - y) <= 1e-9 + 1e-6 * std::fabs(y); }
    else if constexpr (std::is_same_v<A, bool> || std::is_same_v<B, bool> || std::is_same_v<A, char> || std::is_same_v<B, char>) return static_cast<long long>(a) == static_cast<long long>(b);
    else return std::cmp_equal(a, b);
  }
  else if constexpr (std::is_convertible_v<const A&, std::string_view> && std::is_convertible_v<const B&, std::string_view>) return std::string_view(a) == std::string_view(b);
  else if constexpr (is_optional<A>::value && std::is_same_v<B, std::nullopt_t>) return !a;
  else if constexpr (is_optional<A>::value && is_optional<B>::value) return a.has_value() == b.has_value() && (!a || same(*a, *b));
  else if constexpr (is_optional<A>::value) return a.has_value() && same(*a, b);
  else if constexpr (is_pair<A>::value && is_pair<B>::value) return same(a.first, b.first) && same(a.second, b.second);
  else if constexpr (Range<A> && Range<B>) { auto i = std::begin(a), ie = std::end(a); auto j = std::begin(b), je = std::end(b); for (; i != ie && j != je; ++i, ++j) if (!same(static_cast<std::remove_cvref_t<decltype(*i)>>(*i), static_cast<std::remove_cvref_t<decltype(*j)>>(*j))) return false; return i == ie && j == je; }
  else return a == b;
}
inline std::string esc(std::string_view s) { std::string o; for (unsigned char c : s.substr(0, 700)) { if (c == '"' || c == '\\') { o += '\\'; o += char(c); } else if (c == '\n') o += "\\n"; else if (c < 32) o += ' '; else o += char(c); } return o; }
inline void begin(int id) { std::cout.flush(); std::fflush(stdout); std::printf("\x1e{\"start\":%d}\n", id); std::fflush(stdout); }
inline void end(int id, bool ok, std::string_view got, std::string_view want, std::string_view error = {}) { std::cout.flush(); std::printf("\x1e{\"id\":%d,\"ok\":%s,\"got\":\"%s\",\"want\":\"%s\",\"error\":\"%s\"}\n", id, ok ? "true" : "false", esc(got).c_str(), esc(want).c_str(), esc(error).c_str()); std::fflush(stdout); }
template <class F> void guard(int id, F&& f) { begin(id); try { f(); } catch (const std::exception& e) { end(id, false, "", "", std::string("threw an exception: ") + e.what()); } catch (...) { end(id, false, "", "", "threw something that is not a std::exception"); } }
template <class E, class F> Verdict throws(F&& f) { try { f(); } catch (const E&) { return {true, "", ""}; } catch (const std::exception& e) { return {false, std::string("a different exception: ") + e.what(), "the expected exception"}; } return {false, "no exception", "an exception"}; }
inline Verdict near(double got, double want, double tol = 1e-9) { return {std::fabs(got - want) <= tol, show(got), show(want) + " give or take " + show(tol)}; }
template <class F> Verdict within(double ms, F&& f) { auto t = std::chrono::steady_clock::now(); f(); double d = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t).count(); char b[40]; std::snprintf(b, sizeof b, "%.1f ms", d); char w[40]; std::snprintf(w, sizeof w, "under %g ms", ms); return {d <= ms, b, w}; }
template <class F> long allocs_in(F&& f) { long a = desk_allocs; f(); return desk_allocs - a; }
template <class F> long leaked_by(F&& f) { long a = desk_live_blocks; f(); return desk_live_blocks - a; }
// Both sides are arguments of one call, so temporaries live until the comparison is over: make()[0].name == "x" is fine.
template <class A, class B> void check(int id, A&& got, B&& want) { end(id, same(got, want), show(got), show(want)); }
template <class A> void check_as(int id, A&& got, const std::remove_cvref_t<A>& want) { end(id, same(got, want), show(got), show(want)); }
template <class T> void truth(int id, T&& v) { if constexpr (std::is_same_v<std::remove_cvref_t<T>, Verdict>) end(id, v.ok, v.got, v.want); else end(id, bool(v), bool(v) ? "true" : "false", "true"); }
}
using desk::throws; using desk::near; using desk::within; using desk::allocs_in; using desk::leaked_by;
`;
export const STD = `#pragma once\n${HEADERS.map((h) => `#include <${h}>`).join('\n')}\n${CHECK}`;

/* Splits the checks of a question into C++ statements and "call == value" lines. */
export function cppTests(src) {
  const parts = []; let cur = '', depth = 0;
  for (const line of src.split('\n')) {
    if (!cur && !line.trim()) continue; cur += (cur ? '\n' : '') + line; let q = null; const code = line.replace(/\/\/.*$/, (m, i) => ((line.slice(0, i).match(/"/g) || []).length % 2 ? m : ''));
    for (let i = 0; i < code.length; i++) { const c = code[i]; if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; } if (c === '"' || (c === "'" && !/\d/.test(code[i - 1] || ''))) q = c; else if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth--; }
    if (depth > 0) continue;
    const body = cur.replace(/[ \t]*\/\/(?!.*").*$/gm, '').trim(), note = /\/\/\s*(.*)$/.exec(line)?.[1] || '';
    if (!body) { cur = ''; continue; }
    const c = split(body); parts.push(/;$|^#/.test(body) || (/}$/.test(body) && c.right === undefined) ? { stmt: body } : { ...c, note }); cur = '';
  }
  return parts;
}
function split(e) { // finds the top-level ==
  let d = 0, q = null; for (let i = e.length - 1; i > 0; i--) { const c = e[i]; if (q) { if (c === q && e[i - 1] !== '\\') q = null; continue; } if (c === '"' || (c === "'" && !/\d/.test(e[i - 1] || ''))) q = c; else if (')]}'.includes(c)) d++; else if ('([{'.includes(c)) d--; else if (!d && c === '=' && e[i - 1] === '=' && !'<>!='.includes(e[i - 2])) return { left: e.slice(0, i - 1).trim(), right: e.slice(i + 1).trim() }; }
  return { left: e };
}
export function mainFor(parts) {
  let id = 0; const out = [];
  for (const p of parts) {
    if (p.stmt) { out.push(p.stmt); continue; } const n = id++;
    if (p.right === undefined) out.push(`desk::guard(${n}, [&] { desk::truth(${n}, (${p.left})); });`);
    else out.push(`desk::guard(${n}, [&] { ${p.right[0] === '{' ? `desk::check_as(${n}, (${p.left}), ${p.right})` : `desk::check(${n}, (${p.left}), (${p.right}))`}; });`);
  }
  return out.join('\n  ');
}
