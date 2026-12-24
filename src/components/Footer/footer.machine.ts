// The footer. Its top edge sticks to the pointer that crosses it, and snaps back.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Service } from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';
import { animate } from 'motion';
import { maskPath } from '@/lib/mask';
import { quadOut } from '@/lib/timing';

const EDGE = 100;
/** How far down the pointer holds the edge. */
const REACH = 200;

const parts = createAnatomy('footer', ['root', 'surface']).build();

interface FooterSchema {
    state: 'idle';
    props: { id: string };
    event: EventObject;
    effect: string;
}

export const machine = createMachine<FooterSchema>({
    initialState: () => 'idle',
    effects: ['bendEdge'],
    states: { idle: {} },
    implementations: {
        effects: {
            bendEdge({ scope }) {
                const root = scope.query(scope.selector(parts.root))!;
                const surface = scope.query(scope.selector(parts.surface))!;
                const path = maskPath('elastic-mask', '', 'userSpaceOnUse');
                surface.style.clipPath = 'url(#elastic-mask)';

                let width = 0;
                let height = 0;
                let isStuck = false;
                let lastSide = 0;
                const edge = (x = width / 2, y = EDGE) =>
                    `M0,${EDGE} Q${x},${y} ${width},${EDGE} L ${width} ${height} L 0 ${height} Z`;

                // also when the footer shows again after the gallery, which has none
                const resize = new ResizeObserver(() => {
                    width = surface.clientWidth;
                    height = surface.clientHeight;
                    animate(path, { d: edge() }, { duration: 0 });
                });
                resize.observe(surface);

                const release = () => {
                    if (!isStuck) return;
                    isStuck = false;
                    animate(path, { d: edge() }, { type: 'spring', stiffness: 640, damping: 7 });
                };
                // on the footer and not on a layer over it, which would keep the pointer from its text
                const follow = ({ clientX, clientY }: MouseEvent) => {
                    const { left, top } = root.getBoundingClientRect();
                    const x = clientX - left;
                    const y = clientY - top;
                    if (y > REACH) return release();
                    const side = Math.sign(y - EDGE);
                    if (lastSide && lastSide !== side) isStuck = true;
                    lastSide = side;
                    if (isStuck) animate(path, { d: edge(x, y) }, { duration: 0.1, ease: quadOut });
                };
                if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    root.addEventListener('mousemove', follow);
                    root.addEventListener('mouseleave', release);
                }
                return () => {
                    resize.disconnect();
                    root.removeEventListener('mousemove', follow);
                    root.removeEventListener('mouseleave', release);
                };
            },
        },
    },
});

export const connect = ({ scope }: Service<FooterSchema>, normalize: typeof normalizeProps) => ({
    getRootProps: () => normalize.element({ ...parts.root.attrs(scope.id) }),
    getSurfaceProps: () => normalize.element({ ...parts.surface.attrs(scope.id) }),
});
