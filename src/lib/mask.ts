import { animate, mix } from 'motion';
import { clamp } from './utils';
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

const masks = new Map<string, SVGPathElement>();
const createSvg = <Name extends keyof SVGElementTagNameMap>(name: Name) =>
    document.createElementNS('http://www.w3.org/2000/svg', name);

/**
 * The path of the `<clipPath>` with this id, created on first use. It stays in the page and is used
 * again after a client-side navigation.
 */
export function maskPath(
    id: string,
    d: string,
    units: 'objectBoundingBox' | 'userSpaceOnUse' = 'objectBoundingBox'
) {
    let path = masks.get(id);
    if (!path) {
        const svg = createSvg('svg');
        svg.setAttribute('width', '0');
        svg.setAttribute('height', '0');
        svg.style.position = 'absolute';
        const clipPath = createSvg('clipPath');
        clipPath.id = id;
        clipPath.setAttribute('clipPathUnits', units);
        path = createSvg('path');
        clipPath.append(path);
        svg.append(clipPath);
        document.body.append(svg);
        masks.set(id, path);
    }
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
