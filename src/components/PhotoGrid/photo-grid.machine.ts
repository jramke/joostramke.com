// Photos on a plane larger than the screen, which moves against the pointer. One at a time flies into
// the lightbox and back.
import { createAnatomy } from '@zag-js/anatomy';
import {
    createMachine,
    type EventObject,
    type Params,
    type Scope,
    type Service,
} from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';
import { animate, cancelFrame, frame, stagger, styleEffect, transformValue } from 'motion';
import { speed } from '@/lib/utils';
import { bendBetween, bendInFlight, bentRect, maskPath, STRAIGHT, type Bend } from '@/lib/mask';
import { flight, quadOut, slowTrailing, trail } from '@/lib/timing';

const MAX_VELOCITY = 20;
const BASE = 0.05;
const BASE_MOVING = 0.08;
/** Degrees at full speed. */
const TILT = 2.86;
/** How far a photo moves on its own at most, in pixels. */
const DRIFT = 150;

const parts = createAnatomy('photoGrid', [
    'root',
    'plane',
    'item',
    'photo',
    'image',
    'lightbox',
]).build();

interface PhotoGridSchema {
    state: 'idle' | 'open' | 'returning';
    props: { id: string };
    /** The photo that is out of the grid. */
    context: { value: string | null };
    refs: {
        /** The way of that photo: how its sides bend, and its size in the grid relative to the lightbox. */
        way: { bend: Bend; scale: number };
        /** The mask of that photo, which bends on its own. */
        openMask: SVGPathElement | null;
    };
    event: EventObject;
    action: string;
    effect: string;
    guard: string;
}

const getPart = (scope: Scope, part: keyof typeof parts) =>
    scope.query(scope.selector(parts[part]))!;
const byValue = (scope: Scope, part: 'item' | 'photo' | 'image', value: string) =>
    scope.query(`${scope.selector(parts[part])}[data-value="${value}"]`)!;

/** The place in the grid, the photo and its image. */
function getOpen({ scope, context }: Params<PhotoGridSchema>) {
    const value = context.get('value')!;
    return {
        item: byValue(scope, 'item', value),
        photo: byValue(scope, 'photo', value),
        image: byValue(scope, 'image', value) as HTMLImageElement,
    };
}

/** From the middle of the lightbox to the middle of the place in the grid. */
function getWayBack(params: Params<PhotoGridSchema>) {
    const [to, from] = [getOpen(params).item, getPart(params.scope, 'lightbox')].map(element => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
    });
    return { x: to.x - from.x, y: to.y - from.y };
}

export const machine = createMachine<PhotoGridSchema>({
    context: ({ bindable }) => ({
        value: bindable<string | null>(() => ({ defaultValue: null })),
    }),
    refs: () => ({ way: { bend: STRAIGHT, scale: 1 }, openMask: null }),
    initialState: () => 'idle',
    entry: ['reveal'],
    effects: ['followPointer'],
    states: {
        idle: {
            on: { OPEN: { target: 'open', actions: ['lift', 'flyIn'] } },
        },
        open: {
            on: { CLOSE: { target: 'returning' } },
        },
        returning: {
            effects: ['flyBack'],
            on: {
                OPEN: [
                    { guard: 'isSamePhoto', target: 'open', actions: ['turnAround'] },
                    { target: 'open', actions: ['land', 'lift', 'flyIn'] },
                ],
                LANDED: { target: 'idle', actions: ['land'] },
            },
        },
    },
    implementations: {
        guards: {
            isSamePhoto: ({ context, event }) => context.get('value') === event.value,
        },
        actions: {
            reveal({ scope }) {
                getPart(scope, 'plane').classList.remove('opacity-0');
                animate(
                    scope.queryAll(scope.selector(parts.item)),
                    { opacity: [0, 1], scale: [0, 1] },
                    { duration: 0.5, ease: quadOut, delay: stagger(0.04, { startDelay: 0.2 }) }
                );
            },
            /** Moves the photo from the grid into the lightbox. */
            lift(params) {
                const { scope, context, event, refs } = params;
                context.set('value', event.value);
                const { item, photo, image } = getOpen(params);
                const lightbox = getPart(scope, 'lightbox');

                const from = photo.getBoundingClientRect();
                item.style.height = `${item.offsetHeight}px`;
                // it has to be in view now, to be measured
                lightbox.hidden = false;
                lightbox.append(photo);
                const to = photo.getBoundingClientRect();
                // on a narrow screen the image does not fill its box
                const width = Math.min(
                    to.width,
                    (to.height * image.naturalWidth) / image.naturalHeight
                );
                image.style.clipPath = 'url(#photo-mask-open)';
                refs.set('way', { bend: bendBetween(from, to), scale: from.width / width });
            },
            flyIn(params) {
                const { bend, scale } = params.refs.get('way');
                const { x, y } = getWayBack(params);
                bendInFlight(params.refs.get('openMask')!, {
                    rest: BASE,
                    base: BASE_MOVING,
                    bend,
                    turn: 0.11,
                });
                animate(getOpen(params).photo, { x: [x, 0], y: [y, 0], scale: [scale, 1] }, flight);
            },
            turnAround(params) {
                const { bend } = params.refs.get('way');
                bendInFlight(params.refs.get('openMask')!, {
                    rest: BASE,
                    base: BASE_MOVING,
                    bend,
                    turn: 0.11,
                });
                animate(getOpen(params).photo, { x: 0, y: 0, scale: 1 }, flight);
            },
            /** Puts the photo back into the grid. */
            land(params) {
                const { item, photo, image } = getOpen(params);
                item.append(photo);
                item.style.height = '';
                // now for this frame, and for Motion, which would write its last values again
                photo.style.transform = '';
                animate(photo, { x: 0, y: 0, scale: 1 }, { duration: 0 });
                image.style.clipPath = 'url(#photo-mask)';
                params.context.set('value', null);
            },
        },
        effects: {
            followPointer({ scope, state, refs }) {
                const root = getPart(scope, 'root');
                const plane = getPart(scope, 'plane');
                const mask = maskPath('photo-mask', bentRect(BASE, STRAIGHT));
                refs.set('openMask', maskPath('photo-mask-open', bentRect(BASE, STRAIGHT)));
                for (const image of scope.queryAll(scope.selector(parts.image))) {
                    image.style.clipPath = 'url(#photo-mask)';
                }

                const [planeX, planeY] = [trail(slowTrailing), trail(slowTrailing)];
                const [driftX, driftY, rotate, bendX, bendY] = Array.from({ length: 5 }, () =>
                    trail()
                );
                let target = { x: 0, y: 0 };
                let last = target;

                const follow = ({ clientX, clientY }: MouseEvent) => {
                    if (!state.matches('idle')) return;
                    const { offsetWidth: width, offsetHeight: height } = root;
                    const x = (clientX - width / 2) / width;
                    const y = (clientY - height / 2) / height;
                    target = {
                        x: -x * (plane.offsetWidth - width),
                        y: -y * (plane.offsetHeight - height),
                    };
                    planeX.set(target.x);
                    planeY.set(target.y);
                    driftX.set(x);
                    driftY.set(y);
                };
                const bend = () => {
                    const speedX = speed(target.x - last.x, MAX_VELOCITY);
                    bendX.set(speedX);
                    bendY.set(speed(target.y - last.y, MAX_VELOCITY));
                    rotate.set((speedX / 100) * TILT);
                    last = target;

                    const [left, top] = [bendX.get(), bendY.get()];
                    mask.setAttribute('d', bentRect(BASE, { left, right: left, bottom: top, top }));
                };

                const unbind = [
                    styleEffect(plane, { x: planeX, y: planeY }),
                    ...scope.queryAll(scope.selector(parts.item)).map(item => {
                        const [strengthX, strengthY] = [
                            Math.random() * DRIFT,
                            Math.random() * DRIFT,
                        ];
                        return styleEffect(item, {
                            x: transformValue(() => driftX.get() * strengthX),
                            y: transformValue(() => driftY.get() * strengthY),
                            rotate,
                        });
                    }),
                ];
                root.addEventListener('mousemove', follow);
                frame.update(bend, true);
                return () => {
                    root.removeEventListener('mousemove', follow);
                    cancelFrame(bend);
                    for (const stop of unbind) stop();
                };
            },
            flyBack(params) {
                const { bend, scale } = params.refs.get('way');
                const back = {
                    left: -bend.left / 2,
                    bottom: -bend.bottom / 2,
                    right: -bend.right / 2,
                    top: -bend.top / 2,
                };
                bendInFlight(params.refs.get('openMask')!, {
                    rest: BASE,
                    base: BASE_MOVING,
                    bend: back,
                    turn: 0.21,
                });

                let isLeft = false;
                const flying = animate(
                    getOpen(params).photo,
                    { ...getWayBack(params), scale },
                    flight
                );
                // also when another animation takes over
                void flying.then(() => {
                    if (!isLeft) params.send({ type: 'LANDED' });
                });
                return () => {
                    isLeft = true;
                };
            },
        },
    },
});

export function connect(
    { state, send, scope }: Service<PhotoGridSchema>,
    normalize: typeof normalizeProps
) {
    return {
        /** The photo in the lightbox, `null` puts it back. */
        setValue: (value: string | null) =>
            send(value === null ? { type: 'CLOSE' } : { type: 'OPEN', value }),
        getRootProps: () => normalize.element({ ...parts.root.attrs(scope.id) }),
        getPlaneProps: () => normalize.element({ ...parts.plane.attrs(scope.id) }),
        getItemProps: ({ value }: { value: string }) =>
            normalize.element({ ...parts.item.attrs(scope.id), 'data-value': value }),
        getPhotoProps: ({ value }: { value: string }) =>
            normalize.element({ ...parts.photo.attrs(scope.id), 'data-value': value }),
        getImageProps: ({ value }: { value: string }) =>
            normalize.element({ ...parts.image.attrs(scope.id), 'data-value': value }),
        // in view until the photo is back, longer than the dialog is open
        getLightboxProps: () =>
            normalize.element({ ...parts.lightbox.attrs(scope.id), hidden: state.matches('idle') }),
    };
}
