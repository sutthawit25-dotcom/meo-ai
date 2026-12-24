/*
 * Node-API module for Windows: facts about the window in front (size, class, style), whether the pet is still on top, and which mouse buttons are down. It never reads titles or contents.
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

/* look(petHandle: Buffer) -> undefined | [window l,t,r,b, screen l,t,r,b, sameScreen, style, maximised, petOnTop, className] */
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
                           screen == MonitorFromWindow(pet, MONITOR_DEFAULTTONEAREST), GetWindowLongA(front, GWL_STYLE), IsZoomed(front) != 0,
                           (GetWindowLongA(pet, GWL_EXSTYLE) & WS_EX_TOPMOST) != 0};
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

/* inner(petHandle: Buffer, show: Buffer | undefined) -> [exists, visible, width, height]; with a second argument it is shown again when it was left hidden. */
static napi_value inner(napi_env env, napi_callback_info cb) {
  size_t argc = 2, size = 0;
  napi_value arg[2] = {0, 0}, out = 0, v = 0;
  void *data = 0;
  HWND pet = 0, child;
  RECT r = {0, 0, 0, 0};
  int32_t facts[4];
  if (napi_get_cb_info(env, cb, &argc, arg, 0, 0) || argc < 1 || napi_get_buffer_info(env, arg[0], &data, &size) || size != sizeof pet) return 0;
  CopyMemory(&pet, data, sizeof pet);
  child = FindWindowExA(pet, 0, INNER, 0);
  if (child && argc > 1 && IsWindowVisible(pet) && !IsWindowVisible(child)) ShowWindow(child, SW_SHOWNA);
  if (child) GetWindowRect(child, &r);
  facts[0] = child != 0;
  facts[1] = child && (GetWindowLongA(child, GWL_STYLE) & WS_VISIBLE);
  facts[2] = r.right - r.left;
  facts[3] = r.bottom - r.top;
  if (napi_create_array(env, &out)) return 0;
  for (uint32_t i = 0; i < 4; i++)
    if (napi_create_int32(env, facts[i], &v) || napi_set_element(env, out, i, v)) return 0;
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
  if (!napi_create_function(env, "inner", 5, inner, 0, &fn)) napi_set_named_property(env, exports, "inner", fn);
  return exports;
}
