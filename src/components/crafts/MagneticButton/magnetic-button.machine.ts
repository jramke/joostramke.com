// A button that moves towards the mouse while it is near, and snaps back when it leaves. The label
// moves a bit further than the button.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Service } from '@zag-js/core';
import { gsap } from 'gsap';
import type { normalizeProps } from 'html-primitives';

/** How much of the way to the mouse the button moves, and how much of that the label adds. */
const PULL = 0.2;
const LABEL_PULL = 0.3;

const parts = createAnatomy('magneticButton', ['root', 'label']).build();

interface MagneticButtonSchema {
    state: 'idle';
    props: { id: string };
    event: EventObject;
    effect: string;
}

export const machine = createMachine<MagneticButtonSchema>({
    initialState: () => 'idle',
    effects: ['magnetize'],
    states: { idle: {} },
    implementations: {
        effects: {
            magnetize({ scope }) {
                const button = scope.query(scope.selector(parts.root))!;
                const label = scope.query(scope.selector(parts.label))!;

                const move = (x: number, y: number, duration: number, ease: string) => {
                    gsap.to(button, { x, y, duration, ease });
                    gsap.to(label, { x: x * LABEL_PULL, y: y * LABEL_PULL, duration, ease });
                };
                const attract = ({ clientX, clientY }: MouseEvent) => {
                    const { left, top, width, height } = button.getBoundingClientRect();
                    // without what it has moved so far
                    const centerX = left + width / 2 - Number(gsap.getProperty(button, 'x'));
                    const centerY = top + height / 2 - Number(gsap.getProperty(button, 'y'));
                    move((clientX - centerX) * PULL, (clientY - centerY) * PULL, 0.5, 'sine.out');
                };
                const snapBack = () => move(0, 0, 0.8, 'elastic.out(1, 0.6)');

                const media = gsap.matchMedia().add('(hover: hover)', () => {
                    button.addEventListener('mousemove', attract);
                    button.addEventListener('mouseleave', snapBack);
                    return () => {
                        button.removeEventListener('mousemove', attract);
                        button.removeEventListener('mouseleave', snapBack);
                    };
                });
                return () => {
                    media.kill();
                    gsap.killTweensOf([button, label]);
                };
            },
        },
    },
});

export const connect = (
    { scope }: Service<MagneticButtonSchema>,
    normalize: typeof normalizeProps
) => ({
    getRootProps: () => normalize.button({ ...parts.root.attrs(scope.id) }),
    getLabelProps: () => normalize.element({ ...parts.label.attrs(scope.id) }),
});
