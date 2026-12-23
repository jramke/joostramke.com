import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { Flip } from 'gsap/Flip';
import { clamp } from '@/lib/utils';
import type { Bend } from './mask';

gsap.registerPlugin(CustomEase, Flip);

export const smoothIn = CustomEase.create('smooth-in', '.5,.25,0,1.05');

/** Which way each side moves from one box to another, to bend a mask into that direction. */
export function bendBetween(from: DOMRect, to: DOMRect): Bend {
    const direction = (side: keyof Bend) => 100 * clamp(to[side] - from[side], -1, 1);
    return {
        left: direction('left'),
        bottom: direction('bottom'),
        right: direction('right'),
        top: direction('top'),
    };
}

/** The box a `Flip.getState()` of one element recorded. */
export function boundsOf(state: Flip.FlipState): DOMRect {
    return state.elementStates[0].bounds;
}

export { Flip };
