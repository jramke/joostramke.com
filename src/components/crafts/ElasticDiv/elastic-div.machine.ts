// A box whose edges stick to the mouse when it crosses them. Pulled too far, they let go and bounce
// back.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Service } from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';
import { animate, motionValue } from 'motion';
import { maskPath } from '@/lib/mask';
import { clamp } from '@/lib/utils';

/** How far an edge can be pulled, in pixels. */
const REACH = 30;
/** How far it bends then, as a part of the size of the box. */
const BEND = 0.125;
const bounce = { type: 'spring', duration: 0.8, bounce: 0.8 } as const;

const parts = createAnatomy('elasticDiv', ['root']).build();

interface ElasticDivSchema {
    state: 'idle';
    props: { id: string };
    event: EventObject;
    effect: string;
}

/** Of a box that is 1 wide and high. `across` is the side the edge is on, `along` where on it. */
function createEdge(isHorizontal: boolean, side: 0 | 1) {
    const along = motionValue(0.5);
    const pull = motionValue(0);
    let isHeld = false;
    let last: number | undefined;

    const stop = () => {
        along.stop();
        pull.stop();
    };
    const release = () => {
        isHeld = false;
        animate(along, 0.5, bounce);
        animate(pull, 0, bounce);
    };

    return {
        values: [along, pull],
        /** The control point of its curve. */
        point() {
            const across = side + pull.get() * BEND;
            return isHorizontal ? `${along.get()} ${across}` : `${across} ${along.get()}`;
        },
        follow({ clientX, clientY }: PointerEvent, box: DOMRect) {
            const x = (clientX - box.left) / box.width;
            const y = (clientY - box.top) / box.height;
            const position = isHorizontal ? x : y;
            const distance = isHorizontal
                ? clientY - (side ? box.bottom : box.top)
                : clientX - (side ? box.right : box.left);
            const isBeside = position >= 0 && position <= 1;
            const isCrossed = last !== undefined && last > 0 !== distance > 0;
            last = distance;

            if (isCrossed && isBeside) isHeld = true;
            if (!isHeld) return;
            stop(); // it may still bounce
            // a fast mouse is already past it, the edge gets a kick nevertheless
            along.set(clamp(position, 0, 1));
            pull.set(clamp(distance / REACH, -1, 1));
            if (!isBeside || Math.abs(distance) > REACH) release();
        },
        release: () => isHeld && release(),
        stop,
    };
}

export const machine = createMachine<ElasticDivSchema>({
    initialState: () => 'idle',
    effects: ['bendEdges'],
    states: { idle: {} },
    implementations: {
        effects: {
            bendEdges({ scope }) {
                const root = scope.query(scope.selector(parts.root))!;
                const top = createEdge(true, 0);
                const right = createEdge(false, 1);
                const bottom = createEdge(true, 1);
                const left = createEdge(false, 0);
                const edges = [top, right, bottom, left];

                const getPath = () =>
                    `M 0 0 Q ${top.point()} 1 0 Q ${right.point()} 1 1 Q ${bottom.point()} 0 1 Q ${left.point()} 0 0 Z`;
                const mask = maskPath('elastic-div-mask', getPath());
                const draw = () => mask.setAttribute('d', getPath());
                for (const value of edges.flatMap(edge => edge.values)) value.on('change', draw);

                const follow = (event: PointerEvent) => {
                    if (event.pointerType !== 'mouse') return;
                    const box = root.getBoundingClientRect();
                    for (const edge of edges) edge.follow(event, box);
                };
                const release = () => {
                    for (const edge of edges) edge.release();
                };
                addEventListener('pointermove', follow);
                document.documentElement.addEventListener('pointerleave', release);
                return () => {
                    removeEventListener('pointermove', follow);
                    document.documentElement.removeEventListener('pointerleave', release);
                    for (const edge of edges) edge.stop();
                };
            },
        },
    },
});

export const connect = (
    { scope }: Service<ElasticDivSchema>,
    normalize: typeof normalizeProps
) => ({
    getRootProps: () => normalize.element({ ...parts.root.attrs(scope.id) }),
});
