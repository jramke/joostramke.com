import { springValue } from 'motion';

type Bezier = [number, number, number, number];

/** 1 - (1 - t)², for what starts fast and stops softly. */
export const quadOut: Bezier = [1 / 3, 2 / 3, 2 / 3, 1];

/** Starts at once and takes long to settle. */
export const expoOut: Bezier = [0.16, 1, 0.3, 1];

/** For an image that flies from one place to another. */
export const flight = { duration: 0.8, ease: [0.5, 0.25, 0, 1.05] as Bezier };

/** The spring of what trails the pointer. */
export const trailing = { stiffness: 180, damping: 26 };

/** The same for what is large, or follows the page. */
export const slowTrailing = { stiffness: 36, damping: 12 };

/** A value that trails what it is set to. */
export const trail = (spring = trailing) => springValue<number>(0, spring);
