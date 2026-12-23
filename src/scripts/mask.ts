import { animate, mix } from 'motion';
import { clamp } from '@/lib/utils';
import { quadOut } from './timing';

/** How far each side of a mask is bent, -100 to 100. */
export interface Bend {
    left: number;
    bottom: number;
    right: number;
    top: number;
}

export const STRAIGHT: Bend = { left: 0, bottom: 0, right: 0, top: 0 };

/** A rectangle, inset by `base`, whose sides bulge or cave in by up to `base`. */
export function bentRect(base: number, bend: Bend) {
    const near = (amount: number) => base + (base / 100) * amount;
    const far = (amount: number) => 1 - base + (base / 100) * amount;
    const [left, bottom, right, top] = [
        near(bend.left),
        far(bend.bottom),
        far(bend.right),
        near(bend.top),
    ];
    const end = 1 - base;
    return `M ${base} ${base} C ${left} 0.25 ${left} 0.75 ${base} ${end} C 0.25 ${bottom} 0.75 ${bottom} ${end} ${end} C ${right} 0.75 ${right} 0.25 ${end} ${base} C 0.75 ${top} 0.25 ${top} ${base} ${base} Z`;
}

/**
 * The path of the `<clipPath>` with this id, created on first use. It stays in the page and is used
 * again after a client-side navigation.
 */
export function maskPath(
    id: string,
    d: string,
    units: 'objectBoundingBox' | 'userSpaceOnUse' = 'objectBoundingBox'
) {
    if (!document.getElementById(id)) {
        document.body.insertAdjacentHTML(
            'beforeend',
            `<svg height="0" width="0" style="position:absolute"><defs><clipPath id="${id}" clipPathUnits="${units}"><path /></clipPath></defs></svg>`
        );
    }
    const path = document.querySelector<SVGPathElement>(`#${id} path`)!;
    path.setAttribute('d', d);
    return path;
}

/** Which way each side moves from one box to another. */
export function bendBetween(from: DOMRect, to: DOMRect): Bend {
    const direction = (side: keyof Bend) => 100 * clamp(to[side] - from[side], -1, 1);
    return {
        left: direction('left'),
        bottom: direction('bottom'),
        right: direction('right'),
        top: direction('top'),
    };
}

/** Bends a mask while its element flies: until `turn` seconds towards `bend`, then back to `rest`. */
export function bendInFlight(
    path: SVGPathElement,
    { rest, base, bend, turn }: { rest: number; base: number; bend: Bend; turn: number }
) {
    const settle = 0.5;
    const straight = bentRect(rest, STRAIGHT);
    const reached = 1 - (1 - turn / settle) ** 2;
    animate(
        path,
        { d: [null, mix(straight, bentRect(base, bend))(reached), straight] },
        { duration: turn + settle, times: [0, turn / (turn + settle), 1], ease: quadOut }
    );
}
