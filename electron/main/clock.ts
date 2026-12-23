/**
 * Milliseconds that only ever move forward. The computer's clock may be corrected backwards while MEO runs
 * (flat battery, two operating systems), and the cat would then wait for hours before its next move.
 */
const start = Date.now() - performance.now();
export const now = (): number => start + performance.now();
