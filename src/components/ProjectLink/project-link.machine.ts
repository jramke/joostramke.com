// A link with an image that follows the pointer over it, bent and tilted by the movement.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Scope, type Service } from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';
import { cancelFrame, frame, styleEffect } from 'motion';
import { speed } from '@/lib/utils';
import { bentRect, maskPath, STRAIGHT } from '@/lib/mask';
import { trail } from '@/lib/timing';

/** The speed that bends it all the way, in pixels per millisecond. */
const MAX_VELOCITY = 1.5;
const BASE = 0.00096;
/** Degrees at full speed. */
const TILT = 2.86;

const parts = createAnatomy('projectLink', ['root', 'image']).build();

interface ProjectLinkSchema {
    state: 'idle' | 'hovered';
    props: { id: string };
    event: EventObject;
    effect: string;
}

const getRoot = (scope: Scope) => scope.query(scope.selector(parts.root))!;
const getImage = (scope: Scope) => scope.query(scope.selector(parts.image))!;

export const machine = createMachine<ProjectLinkSchema>({
    initialState: () => 'idle',
    // also while it is hidden, so it shows up where the pointer is, and as bent as it moves
    effects: ['followPointer'],
    states: {
        idle: {
            on: { ENTER: { target: 'hovered' } },
        },
        hovered: {
            on: { LEAVE: { target: 'idle' } },
        },
    },
    implementations: {
        effects: {
            followPointer({ scope, state, send }) {
                const link = getRoot(scope);
                const image = getImage(scope);
                // all links share the mask, one at a time is hovered
                const mask = maskPath('hover-mask', bentRect(0, STRAIGHT));
                const [x, y, rotate, bendX, bendY] = Array.from({ length: 5 }, () => trail());
                let pointer: { x: number; y: number } | undefined;
                let last = pointer;

                const follow = () => {
                    if (!pointer) return;
                    const { left, top } = link.getBoundingClientRect();
                    // it starts where the pointer is, and trails it from there
                    const place = last ? 'set' : 'jump';
                    x[place](pointer.x - left - image.clientWidth / 2);
                    y[place](pointer.y - top - image.clientHeight / 2);
                    last ??= pointer;
                };
                const move = ({ clientX, clientY }: MouseEvent) => {
                    pointer = { x: clientX, y: clientY };
                    follow();
                    // the pointer can be over the link before it listens
                    if (state.matches('idle') && link.matches(':hover')) send({ type: 'ENTER' });
                };
                const bend = ({ delta }: { delta: number }) => {
                    if (!pointer || !last) return;
                    // by time, a frame is shorter on a faster screen
                    const max = MAX_VELOCITY * delta;
                    const speedX = speed(pointer.x - last.x, max);
                    bendX.set(speedX);
                    bendY.set(speed(pointer.y - last.y, max));
                    rotate.set((speedX / 100) * TILT);
                    last = pointer;
                    if (!state.matches('hovered')) return;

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

                addEventListener('mousemove', move);
                // without a move when the page loads or scrolls under the pointer
                link.addEventListener('mouseenter', move);
                addEventListener('scroll', follow, { passive: true });
                const unbind = styleEffect(image, { x, y, rotate });
                frame.update(bend, true);
                return () => {
                    removeEventListener('mousemove', move);
                    link.removeEventListener('mouseenter', move);
                    removeEventListener('scroll', follow);
                    cancelFrame(bend);
                    unbind();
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
