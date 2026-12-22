interface Edges { left: number; top: number; right: number; bottom: number }

/** What the operating system says about the window in front. */
export interface ForegroundInfo { window: Edges; screen: Edges; sameScreen: boolean; className: string; style: number; maximised: boolean }

/** Every window with a title bar has this style; programs drop it when they go full screen. */
const WS_DLGFRAME = 0x00400000;
/** The desktop itself and the task switcher also cover the whole screen. */
const SHELL = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'XamlExplorerHostIslandWindow', 'MultitaskingViewFrame', 'Windows.UI.Core.CoreWindow', 'ForegroundStaging']);

/** A game, film or presentation fills the cat's screen. An ordinary maximised window does not count. */
export function looksFullscreen(info: ForegroundInfo | null): boolean {
  if (!info || !info.sameScreen || SHELL.has(info.className)) return false;
  const { window: w, screen: s } = info;
  if (w.left > s.left || w.top > s.top || w.right < s.right || w.bottom < s.bottom) return false;
  // With an auto-hiding taskbar a maximised window covers everything too, but keeps its title bar.
  return !(info.maximised && (info.style & WS_DLGFRAME) !== 0);
}
