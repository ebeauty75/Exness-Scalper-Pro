/* Timeframe ladder  M3 -> M5 -> M15 -> H1 -> H4.  One file per timeframe (m3.js ... h4.js); add or retune a timeframe there.
   Rule: the SETUP timeframe is scored by engine.js, every HIGHER timeframe votes on direction (mtf.js), the next LOWER one is the trigger cadence. */
import { TF as M3 } from './m3.js';
import { TF as M5 } from './m5.js';
import { TF as M15 } from './m15.js';
import { TF as H1 } from './h1.js';
import { TF as H4 } from './h4.js';
export { M3, M5, M15, H1, H4 };
export const LADDER = [M3, M5, M15, H1, H4];
export const byId = (id) => LADDER.find((t) => t.id === id) || M5;
export const higherThan = (setupId) => LADDER.slice(LADDER.indexOf(byId(setupId)) + 1);
export const triggerOf = (setupId) => LADDER[Math.max(0, LADDER.indexOf(byId(setupId)) - 1)];
