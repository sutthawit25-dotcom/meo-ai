import { describe, expect, it } from 'vitest';
import { looksFullscreen, type ForegroundInfo } from '@services/desktop/fullscreen';

const screen = { left: 0, top: 0, right: 1920, bottom: 1080 };
const game: ForegroundInfo = { window: screen, screen, sameScreen: true, className: 'UnityWndClass', style: 0x14000000, maximised: false };

describe('full screen detection', () => {
  it('sees games, films and slide shows', () => {
    expect(looksFullscreen(game)).toBe(true);
    expect(looksFullscreen({ ...game, className: 'Chrome_WidgetWin_1', maximised: true, style: 0x17000000 })).toBe(true);
  });
  it('ignores everything ordinary', () => {
    expect(looksFullscreen(null)).toBe(false);
    expect(looksFullscreen({ ...game, className: 'WorkerW' })).toBe(false);
    expect(looksFullscreen({ ...game, window: { ...screen, bottom: 1040 } })).toBe(false);
    expect(looksFullscreen({ ...game, window: { left: -8, top: -8, right: 1928, bottom: 1088 }, maximised: true, style: 0x15cf0000 })).toBe(false);
  });
  it('ignores a film on the other screen', () => expect(looksFullscreen({ ...game, sameScreen: false })).toBe(false));
});
