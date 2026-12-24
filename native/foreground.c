/*
 * Node-API module for Windows: facts about the window in front (size, class, style), which mouse buttons are down, and whether the pet can take them. It also brings the pet back in front of other windows. It never reads titles or contents.
 * Rebuild with `npm run native`. The Node-API functions are looked up in the running program, so no import library
 * is needed and the same file works in "MEO AI.exe", electron.exe and node.exe.
 */
#include <windows.h>
#include <stdint.h>

typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_callback_info__ *napi_callback_info;
typedef napi_value (*napi_callback)(napi_env, napi_callback_info);

#define API(name, ...) static int (*name)(__VA_ARGS__)
API(napi_create_function, napi_env, const char *, size_t, napi_callback, void *, napi_value *);
API(napi_get_cb_info, napi_env, napi_callback_info, size_t *, napi_value *, napi_value *, void **);
API(napi_get_buffer_info, napi_env, napi_value, void **, size_t *);
API(napi_create_array, napi_env, napi_value *);
API(napi_set_element, napi_env, napi_value, uint32_t, napi_value);
API(napi_create_int32, napi_env, int32_t, napi_value *);
API(napi_set_named_property, napi_env, napi_value, const char *, napi_value);
API(napi_create_string_latin1, napi_env, const char *, size_t, napi_value *);

/* look(petHandle: Buffer) -> undefined | [window l,t,r,b, screen l,t,r,b, sameScreen, style, maximised, className] */
static napi_value look(napi_env env, napi_callback_info cb) {
  size_t argc = 1, size = 0;
  napi_value arg = 0, out = 0, v = 0;
  void *data = 0;
  HWND pet = 0, front = GetForegroundWindow();
  RECT r;
  MONITORINFO m = {.cbSize = sizeof m};
  char name[128];
  if (napi_get_cb_info(env, cb, &argc, &arg, 0, 0) || argc < 1 || napi_get_buffer_info(env, arg, &data, &size) || size != sizeof pet) return 0;
  CopyMemory(&pet, data, sizeof pet);
  if (!front) return 0;
  HMONITOR screen = MonitorFromWindow(front, MONITOR_DEFAULTTONEAREST);
  if (!GetWindowRect(front, &r) || !GetMonitorInfoA(screen, &m)) return 0;
  const int32_t facts[] = {r.left, r.top, r.right, r.bottom, m.rcMonitor.left, m.rcMonitor.top, m.rcMonitor.right, m.rcMonitor.bottom,
                           screen == MonitorFromWindow(pet, MONITOR_DEFAULTTONEAREST), GetWindowLongA(front, GWL_STYLE), IsZoomed(front) != 0};
  const uint32_t n = sizeof facts / sizeof *facts;
  if (napi_create_array(env, &out)) return 0;
  for (uint32_t i = 0; i < n; i++)
    if (napi_create_int32(env, facts[i], &v) || napi_set_element(env, out, i, v)) return 0;
  if (napi_create_string_latin1(env, name, (size_t)GetClassNameA(front, name, sizeof name), &v) || napi_set_element(env, out, n, v)) return 0;
  return out;
}

/*
 * mouse(petHandle: Buffer) -> [buttons, swapped, whose, className]
 * buttons: 1 left, 2 right, 4 wheel, 8 and 16 the side buttons, as the hardware reports them. whose: 1 if a click right now would go to the pet.
 */
static napi_value mouse(napi_env env, napi_callback_info cb) {
  static const int keys[] = {VK_LBUTTON, VK_RBUTTON, VK_MBUTTON, VK_XBUTTON1, VK_XBUTTON2};
  size_t argc = 1, size = 0;
  napi_value arg = 0, out = 0, v = 0;
  void *data = 0;
  HWND pet = 0, hit;
  POINT p;
  char name[128] = "";
  int32_t facts[3] = {0, GetSystemMetrics(SM_SWAPBUTTON) != 0, 0};
  if (napi_get_cb_info(env, cb, &argc, &arg, 0, 0) || argc < 1 || napi_get_buffer_info(env, arg, &data, &size) || size != sizeof pet) return 0;
  CopyMemory(&pet, data, sizeof pet);
  if (!GetCursorPos(&p)) return 0;
  for (int i = 0; i < 5; i++) if (GetAsyncKeyState(keys[i]) & 0x8000) facts[0] |= 1 << i;
  hit = WindowFromPoint(p);
  if (hit) {
    GetClassNameA(hit, name, sizeof name);
    facts[2] = GetAncestor(hit, GA_ROOT) == pet;
  }
  if (napi_create_array(env, &out)) return 0;
  for (uint32_t i = 0; i < 3; i++)
    if (napi_create_int32(env, facts[i], &v) || napi_set_element(env, out, i, v)) return 0;
  if (napi_create_string_latin1(env, name, (size_t)lstrlenA(name), &v) || napi_set_element(env, out, 3, v)) return 0;
  return out;
}

/* Chromium takes the mouse with a window of its own inside the pet's window. */
static const char INNER[] = "Chrome_RenderWidgetHostHWND";

/* heal(petHandle: Buffer) -> 1 if the pet was visible while the inner window was not; it is shown again. Otherwise 0. */
static napi_value heal(napi_env env, napi_callback_info cb) {
  size_t argc = 1, size = 0;
  napi_value arg = 0, out = 0;
  void *data = 0;
  HWND pet = 0, inner;
  if (napi_get_cb_info(env, cb, &argc, &arg, 0, 0) || argc < 1 || napi_get_buffer_info(env, arg, &data, &size) || size != sizeof pet) return 0;
  CopyMemory(&pet, data, sizeof pet);
  inner = FindWindowExA(pet, 0, INNER, 0);
  const int deaf = inner && IsWindowVisible(pet) && !IsWindowVisible(inner);
  if (deaf) ShowWindow(inner, SW_SHOWNA);
  return napi_create_int32(env, deaf, &out) ? 0 : out;
}

/* A window that someone can see, big enough to matter. Menus, tips and the taskbar may cover the pet for a moment, and overlays that let the mouse through do not count. */
static int covers(HWND h, const RECT *pet) {
  static const char *const may[] = {"#32768", "tooltips_class32", "ComboLBox", "Shell_TrayWnd", "Shell_SecondaryTrayWnd", "NotifyIconOverflowWindow", "TopLevelWindowForOverflowXamlIsland", "IME", "MSCTFIME UI"};
  static HRESULT (WINAPI *attribute)(HWND, DWORD, PVOID, DWORD);
  static int looked;
  char name[64] = "";
  DWORD process = 0, cloaked = 0;
  RECT r, both;
  if (!IsWindowVisible(h) || IsIconic(h) || (GetWindowLongA(h, GWL_EXSTYLE) & WS_EX_TRANSPARENT)) return 0;
  if (!GetWindowRect(h, &r) || !IntersectRect(&both, &r, pet)) return 0;
  GetWindowThreadProcessId(h, &process);
  if (process == GetCurrentProcessId()) return 0;
  GetClassNameA(h, name, sizeof name);
  for (unsigned i = 0; i < sizeof may / sizeof *may; i++) if (!lstrcmpiA(name, may[i])) return 0;
  if (!looked) {
    HMODULE dwm = LoadLibraryA("dwmapi.dll");
    if (dwm) *(FARPROC *)&attribute = GetProcAddress(dwm, "DwmGetWindowAttribute");
    looked = 1;
  }
  /* 14: DWMWA_CLOAKED, a window that exists but is not drawn (another desktop, a sleeping app) */
  return !(attribute && !attribute(h, 14, &cloaked, sizeof cloaked) && cloaked);
}

static HWND above(HWND pet) {
  RECT r;
  int left = 500;
  if (!GetWindowRect(pet, &r)) return 0;
  /* only the lower half of the window, where the animal is; the rest is empty glass */
  r.top += (r.bottom - r.top) / 2;
  for (HWND h = GetWindow(pet, GW_HWNDPREV); h && left--; h = GetWindow(h, GW_HWNDPREV)) if (covers(h, &r)) return h;
  return 0;
}

/*
 * raise(petHandle: Buffer) -> undefined if nothing is in front of the pet, otherwise [worked, wasTopmost, coverIsTopmost, className of the cover].
 * Windows can say "always on top" about a window that is nevertheless behind others, so the real order is looked at, not the style.
 */
static napi_value raise(napi_env env, napi_callback_info cb) {
  const UINT quiet = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_NOSENDCHANGING;
  size_t argc = 1, size = 0;
  napi_value arg = 0, out = 0, v = 0;
  void *data = 0;
  HWND pet = 0, cover;
  char name[128] = "";
  int32_t facts[3];
  if (napi_get_cb_info(env, cb, &argc, &arg, 0, 0) || argc < 1 || napi_get_buffer_info(env, arg, &data, &size) || size != sizeof pet) return 0;
  CopyMemory(&pet, data, sizeof pet);
  if (!IsWindowVisible(pet)) return 0;
  facts[1] = (GetWindowLongA(pet, GWL_EXSTYLE) & WS_EX_TOPMOST) != 0;
  cover = above(pet);
  if (!cover && facts[1]) return 0;
  facts[2] = cover && (GetWindowLongA(cover, GWL_EXSTYLE) & WS_EX_TOPMOST);
  if (cover) GetClassNameA(cover, name, sizeof name);
  /* An ordinary window in front of a "topmost" one: Windows has lost count, and only leaving the group and joining it again helps. */
  if (cover && facts[1] && !facts[2]) SetWindowPos(pet, HWND_NOTOPMOST, 0, 0, 0, 0, quiet);
  SetWindowPos(pet, HWND_TOPMOST, 0, 0, 0, 0, quiet);
  facts[0] = above(pet) == 0;
  if (napi_create_array(env, &out)) return 0;
  for (uint32_t i = 0; i < 3; i++)
    if (napi_create_int32(env, facts[i], &v) || napi_set_element(env, out, i, v)) return 0;
  if (napi_create_string_latin1(env, name, (size_t)lstrlenA(name), &v) || napi_set_element(env, out, 3, v)) return 0;
  return out;
}

#define FIND(name) if (!(name = (void *)GetProcAddress(GetModuleHandleA(0), #name))) return exports
__declspec(dllexport) int32_t node_api_module_get_api_version_v1(void) { return 8; }
__declspec(dllexport) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
  napi_value fn;
  FIND(napi_create_function); FIND(napi_get_cb_info); FIND(napi_get_buffer_info); FIND(napi_create_array);
  FIND(napi_set_element); FIND(napi_create_int32); FIND(napi_create_string_latin1); FIND(napi_set_named_property);
  if (!napi_create_function(env, "look", 4, look, 0, &fn)) napi_set_named_property(env, exports, "look", fn);
  if (!napi_create_function(env, "mouse", 5, mouse, 0, &fn)) napi_set_named_property(env, exports, "mouse", fn);
  if (!napi_create_function(env, "raise", 5, raise, 0, &fn)) napi_set_named_property(env, exports, "raise", fn);
  if (!napi_create_function(env, "heal", 4, heal, 0, &fn)) napi_set_named_property(env, exports, "heal", fn);
  return exports;
}
