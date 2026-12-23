/*
 * Node-API module for Windows: facts about the window in front (size, class, style), and whether the pet is still on top. It never reads titles or contents.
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

#define FIND(name) if (!(name = (void *)GetProcAddress(GetModuleHandleA(0), #name))) return exports
__declspec(dllexport) int32_t node_api_module_get_api_version_v1(void) { return 8; }
__declspec(dllexport) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
  napi_value fn;
  FIND(napi_create_function); FIND(napi_get_cb_info); FIND(napi_get_buffer_info); FIND(napi_create_array);
  FIND(napi_set_element); FIND(napi_create_int32); FIND(napi_create_string_latin1);
  return napi_create_function(env, "look", 4, look, 0, &fn) ? exports : fn;
}
