// A link with an image that follows the pointer over it, bent and tilted by the movement.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Scope, type Service } from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';
import { cancelFrame, frame, styleEffect, type MotionValue } from 'motion';
import { speed } from '@/lib/utils';
import { bentRect, maskPath, STRAIGHT } from '@/scripts/mask';
import { trail } from '@/scripts/timing';

const MAX_VELOCITY = 25;
const BASE = 0.00096;
/** Degrees at full speed. */
const TILT = 2.86;

const parts = createAnatomy('projectLink', ['root', 'image']).build();

interface ProjectLinkSchema {
    state: 'idle' | 'hovered';
    props: { id: string };
    refs: { pointer: { x: number; y: number }; rotate: MotionValue<number> | null };
    event: EventObject;
    effect: string;
}

const getRoot = (scope: Scope) => scope.query(scope.selector(parts.root))!;
const getImage = (scope: Scope) => scope.query(scope.selector(parts.image))!;

export const machine = createMachine<ProjectLinkSchema>({
    refs: () => ({ pointer: { x: 0, y: 0 }, rotate: null }),
    initialState: () => 'idle',
    // also while it is hidden, so it shows up where the pointer is
    effects: ['followPointer'],
    states: {
        idle: {
            on: { ENTER: { target: 'hovered' } },
        },
        hovered: {
            effects: ['bendWithSpeed'],
            on: { LEAVE: { target: 'idle' } },
        },
    },
    implementations: {
        effects: {
            followPointer({ scope, refs }) {
                const link = getRoot(scope);
                const image = getImage(scope);
                const [x, y, rotate] = [trail(), trail(), trail()];
                refs.set('rotate', rotate);

                const follow = () => {
                    const { left, top } = link.getBoundingClientRect();
                    const pointer = refs.get('pointer');
                    x.set(pointer.x - left - image.clientWidth / 2);
                    y.set(pointer.y - top - image.clientHeight / 2);
                };
                const move = ({ clientX, clientY }: MouseEvent) => {
                    refs.set('pointer', { x: clientX, y: clientY });
                    follow();
                };
                addEventListener('mousemove', move);
                addEventListener('scroll', follow, { passive: true });
                const unbind = styleEffect(image, { x, y, rotate });
                return () => {
                    removeEventListener('mousemove', move);
                    removeEventListener('scroll', follow);
                    unbind();
                };
            },
            bendWithSpeed({ refs }) {
                // all links share the mask, one at a time is hovered
                const mask = maskPath('hover-mask', bentRect(0, STRAIGHT));
                const [bendX, bendY] = [trail(), trail()];
                let last = refs.get('pointer');

                const bend = () => {
                    const pointer = refs.get('pointer');
                    const speedX = speed(pointer.x - last.x, MAX_VELOCITY);
                    bendX.set(speedX);
                    bendY.set(speed(pointer.y - last.y, MAX_VELOCITY));
                    refs.get('rotate')?.set((speedX / 100) * TILT);
                    last = pointer;

                    const [horizontal, vertical] = [bendX.get(), bendY.get()];
                    const base = BASE * Math.max(Math.abs(horizontal), Math.abs(vertical));
                    mask.setAttribute(
                        'd',
                        bentRect(base, {
                            left: horizontal,
                            right: horizontal,
                            bottom: vertical,
                            top: vertical,
                        })
                    );
                };
                frame.update(bend, true);
                return () => {
                    cancelFrame(bend);
                    refs.get('rotate')?.set(0);
                };
            },
        },
    },
});

export function connect(
    { state, send, scope }: Service<ProjectLinkSchema>,
    normalize: typeof normalizeProps
) {
    return {
        getRootProps: () =>
            normalize.element({
                ...parts.root.attrs(scope.id),
                onMouseEnter: () => send({ type: 'ENTER' }),
                onMouseLeave: () => send({ type: 'LEAVE' }),
            }),
        getImageProps: () =>
            normalize.element({
                ...parts.image.attrs(scope.id),
                'aria-hidden': true,
                'data-state': state.matches('hovered') ? 'visible' : 'hidden',
            }),
    };
}
