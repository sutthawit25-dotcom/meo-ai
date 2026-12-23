import { FOODS, type FoodId } from '@shared/foods';
import type { FxName, PetState, Vec } from '@shared/pet';
import { Priority } from '@shared/pet';

type Range = readonly [min: number, max: number];

export type Step =
  | { kind: 'anim'; state: PetState; animation: string; ms: Range; fx?: FxName; say?: readonly string[]; food?: FoodId }
  | { kind: 'move'; state: PetState; gait: 'walk' | 'run'; distance: Range; vertical?: number; to?: Vec | 'owner'; fx?: FxName };

export interface Activity {
  id: string;
  priority: Priority;
  /** Relative chance of being picked. Only autonomous activities use it. */
  weight: number;
  cooldownMs: number;
  steps: readonly Step[];
}

const anim = (state: PetState, animation: string, ms: Range, extra: { fx?: FxName; say?: readonly string[]; food?: FoodId } = {}): Step =>
  ({ kind: 'anim', state, animation, ms, ...extra });
const walk = (distance: Range, vertical = 0.25, state: PetState = 'WALKING'): Step =>
  ({ kind: 'move', state, gait: 'walk', distance, vertical });

const SEC = 1000;

/** What the cat may decide to do by itself. Add an entry here to teach it something new. */
export const AUTONOMOUS_ACTIVITIES: readonly Activity[] = [
  { id: 'stand', priority: Priority.AUTONOMOUS, weight: 20, cooldownMs: 4 * SEC, steps: [anim('IDLE', 'idle', [3000, 7000])] },
  { id: 'stand_side', priority: Priority.AUTONOMOUS, weight: 12, cooldownMs: 20 * SEC, steps: [anim('IDLE', 'stand', [3000, 6000])] },
  { id: 'look_both_ways', priority: Priority.AUTONOMOUS, weight: 10, cooldownMs: 30 * SEC, steps: [anim('CURIOUS', 'look_around', [3000, 6000])] },
  { id: 'yawn', priority: Priority.AUTONOMOUS, weight: 6, cooldownMs: 90 * SEC, steps: [anim('IDLE', 'yawn', [2150, 2150]), anim('SITTING', 'sit', [3000, 6000])] },
  { id: 'slow_blink', priority: Priority.AUTONOMOUS, weight: 6, cooldownMs: 90 * SEC, steps: [anim('HAPPY', 'slow_blink', [2350, 2350], { fx: 'heart' }), anim('IDLE', 'idle', [1500, 3000])] },
  { id: 'shake', priority: Priority.AUTONOMOUS, weight: 5, cooldownMs: 100 * SEC, steps: [anim('GROOMING', 'shake', [1000, 1000]), anim('SITTING', 'sit', [2000, 4000])] },
  { id: 'sneeze', priority: Priority.AUTONOMOUS, weight: 3, cooldownMs: 200 * SEC, steps: [anim('SURPRISED', 'sneeze', [1300, 1300]), anim('IDLE', 'idle', [1500, 3000])] },
  { id: 'drink', priority: Priority.AUTONOMOUS, weight: 5, cooldownMs: 180 * SEC, steps: [walk([80, 240], 0), anim('EATING', 'drink', [4000, 7000]), anim('GROOMING', 'groom', [2000, 3500])] },
  { id: 'stroll', priority: Priority.AUTONOMOUS, weight: 28, cooldownMs: 5 * SEC, steps: [walk([90, 420]), anim('IDLE', 'idle', [1200, 3000])] },
  { id: 'look_around', priority: Priority.AUTONOMOUS, weight: 12, cooldownMs: 20 * SEC, steps: [anim('CURIOUS', 'curious', [2500, 4500], { fx: 'question' }), anim('IDLE', 'idle', [800, 2000])] },
  { id: 'sit_rest', priority: Priority.AUTONOMOUS, weight: 14, cooldownMs: 25 * SEC, steps: [anim('SITTING', 'sit', [6000, 14000])] },
  { id: 'groom', priority: Priority.AUTONOMOUS, weight: 11, cooldownMs: 40 * SEC, steps: [anim('GROOMING', 'groom', [4000, 8000]), anim('SITTING', 'sit', [1500, 3000])] },
  { id: 'hop', priority: Priority.AUTONOMOUS, weight: 7, cooldownMs: 30 * SEC, steps: [anim('JUMPING', 'jump', [1190, 1190]), anim('HAPPY', 'happy', [900, 1500])] },
  {
    id: 'chase_bug', priority: Priority.AUTONOMOUS, weight: 7, cooldownMs: 75 * SEC,
    steps: [
      anim('CURIOUS', 'listening', [1500, 2500], { fx: 'bug' }),
      { kind: 'move', state: 'RUNNING', gait: 'run', distance: [220, 560], vertical: 0, fx: 'bug' },
      anim('JUMPING', 'jump', [1190, 1190], { fx: 'bug' }),
      anim('CURIOUS', 'curious', [1500, 2500], { fx: 'question' }),
    ],
  },
  { id: 'zoomies', priority: Priority.AUTONOMOUS, weight: 4, cooldownMs: 120 * SEC, steps: [
    { kind: 'move', state: 'RUNNING', gait: 'run', distance: [260, 620], vertical: 0 },
    { kind: 'move', state: 'RUNNING', gait: 'run', distance: [260, 620], vertical: 0 },
    anim('HAPPY', 'happy', [1200, 2000], { fx: 'note' }),
  ] },
  { id: 'yarn', priority: Priority.AUTONOMOUS, weight: 9, cooldownMs: 60 * SEC, steps: [anim('PLAYING', 'play', [5000, 10000]), anim('HAPPY', 'happy', [1000, 1800], { fx: 'note' })] },
  { id: 'explore', priority: Priority.AUTONOMOUS, weight: 9, cooldownMs: 60 * SEC, steps: [
    walk([160, 480], 0.2, 'EXPLORING'), anim('CURIOUS', 'curious', [1500, 2600], { fx: 'question' }),
    walk([120, 360], 0.5, 'EXPLORING'), anim('CURIOUS', 'listening', [1500, 2600]),
    walk([120, 360], 0.2, 'EXPLORING'),
  ] },
  { id: 'visit', priority: Priority.AUTONOMOUS, weight: 14, cooldownMs: 240 * SEC, steps: [
    { kind: 'move', state: 'WALKING', gait: 'walk', distance: [0, 0], to: 'owner' },
    anim('HAPPY', 'happy', [2200, 2800], { fx: 'heart', say: ['มาหาแล้ว~', 'ทำอะไรอยู่เหรอ?', '{name} คิดถึงเลยมาหา', 'ขออยู่ข้างๆ นะ'] }),
    anim('SITTING', 'sit', [6000, 12000]),
  ] },
  { id: 'nap', priority: Priority.AUTONOMOUS, weight: 6, cooldownMs: 240 * SEC, steps: [
    anim('SITTING', 'sit', [2000, 4000]), anim('SLEEPING', 'sleep', [25000, 60000], { fx: 'zzz' }),
    anim('IDLE', 'stretch', [2450, 2450]), walk([80, 240]),
  ] },
  { id: 'chatter', priority: Priority.AUTONOMOUS, weight: 4, cooldownMs: 300 * SEC, steps: [
    anim('TALKING', 'talking', [2600, 3200], { say: ['เหมียว~', 'เมี้ยว!', 'วันนี้อากาศน่านอนเนอะ', 'ขอยืดเส้นแป๊บนึงนะ', 'พักสายตาบ้างก็ดีนะ', '{name} อยู่ตรงนี้นะ'] }),
  ] },
];

const user = (id: string, steps: Step[]): Activity => ({ id, priority: Priority.USER, weight: 0, cooldownMs: 0, steps });

export const USER_ACTIVITIES = {
  pet: user('user_pet', [anim('PETTED', 'petting', [2200, 2800], { fx: 'heart', say: ['คร่อก~ คร่อก~', 'สบายจัง…', 'ลูบอีกหน่อยสิ'] }), anim('SITTING', 'sit', [1500, 2500])]),
  poke_surprised: user('user_poke_surprised', [anim('SURPRISED', 'surprised', [1300, 1300], { fx: 'exclaim' }), anim('IDLE', 'idle', [800, 1500])]),
  poke_happy: user('user_poke_happy', [anim('HAPPY', 'happy', [1600, 2200], { fx: 'note', say: ['เมี้ยว!', 'ว่าไง~', 'เล่นกันไหม?'] })]),
  play: user('user_play', [anim('PLAYING', 'play', [6000, 8000]), anim('HAPPY', 'excited', [1600, 2200], { fx: 'sparkle', say: ['สนุกจัง!'] })]),
  sleep: user('user_sleep', [anim('SITTING', 'sit', [700, 900]), anim('SLEEPING', 'sleep', [90000, 150000], { fx: 'zzz' }), anim('IDLE', 'stretch', [2450, 2450])]),
  wake: user('user_wake', [anim('IDLE', 'stretch', [2450, 2450]), anim('IDLE', 'idle', [1500, 2500])]),
  jump: user('user_jump', [anim('JUMPING', 'jump', [1190, 1190]), anim('HAPPY', 'happy', [900, 1200])]),
  dropped: user('user_dropped', [anim('SURPRISED', 'surprised', [1000, 1000]), anim('SITTING', 'sit', [3500, 6000])]),
  greet: user('user_greet', [anim('HAPPY', 'happy', [2000, 2600], { fx: 'heart', say: ['{name} มาแล้ว~', 'เหมียว! {name} เองนะ'] }), anim('IDLE', 'idle', [1500, 2500])]),
  named: user('user_named', [anim('HAPPY', 'happy', [2600, 3200], { fx: 'heart', say: ['ชื่อ {name} เหรอ? ชอบจัง!', '{name}… เพราะดีนะ!'] }), anim('SITTING', 'sit', [1500, 2500])]),
} as const;

/** Eats from the bowl. Words depend on whether it is the favourite, and on how full the cat already was. */
export const feed = (food: FoodId, favourite: boolean, full: boolean): Activity => user('user_feed', [
  anim('EATING', 'eating', [5000, 6500], { food }),
  anim('HAPPY', favourite ? 'excited' : 'happy', [2000, 2600], {
    fx: 'heart',
    say: full ? ['อิ่มแปล้เลย~', 'พุงจะแตกแล้ว แต่อร่อย!'] : favourite ? [`${FOODS[food].name}! ของโปรดเลย!`, `{name} รัก${FOODS[food].name}ที่สุด!`] : ['อร่อยจัง!', 'ขอบคุณนะ เหมียว~', `${FOODS[food].name}อร่อยดีนะ`],
  }),
  anim('GROOMING', 'groom', [2500, 3500]),
]);

const need = (id: string, steps: Step[]): Activity => ({ id, priority: Priority.NEEDS, weight: 0, cooldownMs: 0, steps });

/** Asking nicely, or solving it alone. The user can interrupt all of these. */
export const NEED_ACTIVITIES = {
  hungry: need('need_food', [anim('SAD', 'sad', [3000, 3800], { say: ['หิวแล้วน้า~', '{name} ท้องร้องแล้ว', 'มีอะไรกินบ้างไหม?'] }), anim('SITTING', 'sit', [3000, 5000])]),
  bored: need('need_play', [anim('CURIOUS', 'curious', [2800, 3400], { say: ['เบื่อจัง เล่นกันไหม?', '{name} อยากเล่นไหมพรม'] }), anim('SITTING', 'sit', [3000, 5000])]),
  sleepy: need('need_sleep', [anim('IDLE', 'yawn', [2150, 2150]), anim('SITTING', 'sit', [900, 1500]), anim('SLEEPING', 'sleep', [90_000, 140_000], { fx: 'zzz' }), anim('IDLE', 'stretch', [2450, 2450])]),
} as const;

/** Friendship reached a new level. */
export const closer = (label: string): Activity => need('closer', [anim('HAPPY', 'excited', [3200, 3800], { fx: 'sparkle', say: [`ตอนนี้เรา${label}แล้วนะ!`] }), anim('SITTING', 'sit', [2000, 3000])]);

/** A short message from the app itself. `asked`: the owner is waiting for it, so it may wake the cat. */
/** Dogs say the same things in their own words. */
export const inDogWords = (text: string): string => text.replaceAll('เหมียว', 'โฮ่ง').replaceAll('เมี้ยว', 'บ๊อก').replaceAll('คร่อก~ คร่อก~', 'หงิง~ หงิง~').replaceAll('ไหมพรม', 'ลูกบอล');

export const announce = (text: string, asked: boolean): Activity => ({ id: 'announce', priority: asked ? Priority.USER : Priority.ASSISTANT, weight: 0, cooldownMs: 0, steps: [anim('TALKING', 'talking', [6000, 6000], { say: [text] })] });

export const callTo = (to: Vec): Activity => user('user_call', [
  { kind: 'move', state: 'RUNNING', gait: 'run', distance: [0, 0], to },
  anim('HAPPY', 'happy', [1600, 2200], { fx: 'heart', say: ['เรียกเหรอ?'] }),
]);
