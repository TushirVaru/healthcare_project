import { VIDEO_MAX_MS, VOICE_MAX_MS } from '@healthcare/contracts';

/**
 * Voice and video recording duration limits.
 *
 * Voice: production limits come from @healthcare/contracts (13 min warning, 15 min hard stop).
 * In __DEV__ builds only, a single constant override speeds up manual QA (20 s warning, 30 s hard stop).
 *
 * Video: fixed 20 s maximum from VIDEO_MAX_MS, with warning at 15 s.
 */
const DEV_VOICE_WARNING_MS = 20 * 1000;
const DEV_VOICE_HARD_LIMIT_MS = 30 * 1000;
const PROD_VOICE_WARNING_MS = 13 * 60 * 1000;

export const WARNING_MS = __DEV__ ? DEV_VOICE_WARNING_MS : PROD_VOICE_WARNING_MS;
export const HARD_LIMIT_MS = __DEV__ ? DEV_VOICE_HARD_LIMIT_MS : VOICE_MAX_MS;

export const VIDEO_WARNING_MS = 15 * 1000;
export const VIDEO_HARD_LIMIT_MS = VIDEO_MAX_MS;
