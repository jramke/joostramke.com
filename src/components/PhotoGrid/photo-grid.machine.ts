// Photos on a plane larger than the screen, which moves against the pointer, or in a plain grid. One at
// a time flies into the lightbox and back.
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
import { flight, quadOut, trail } from '@/lib/timing';

const MAX_VELOCITY = 20;
const BASE = 0.05;
const BASE_MOVING = 0.08;
/** Degrees at full speed. */
const TILT = 2.86;
/** How far a photo moves on its own at most, in pixels. */
const DRIFT = 150;
/** The spring of the plane. */
const planeTrailing = { stiffness: 90, damping: 19 };

const parts = createAnatomy('photoGrid', [
    'root',
    'intro',
    'plane',
    'item',
    'photo',
    'image',
    'lightbox',
]).build();

export type View = 'floating' | 'grid';

interface Point {
    x: number;
    y: number;
}

interface PhotoGridSchema {
    state: 'idle' | 'open' | 'returning';
    props: { id: string };
    /** The photo that is out of the grid. */
    context: { value: string | null; view: View };
    refs: {
        /**
         * The way of that photo: how its sides bend, where it starts, and its size in the grid. Both
         * relative to the lightbox.
         */
        way: { bend: Bend; start: Point & { scale: number }; scale: number };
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

function getCenter(element: HTMLElement): Point {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
}

/** From the middle of one element to the middle of another. */
const getDistance = (from: Point, to: Point): Point => ({ x: to.x - from.x, y: to.y - from.y });

export const machine = createMachine<PhotoGridSchema>({
    context: ({ bindable }) => ({
        value: bindable<string | null>(() => ({ defaultValue: null })),
        view: bindable<View>(() => ({ defaultValue: 'floating' })),
    }),
    refs: () => ({
        way: { bend: STRAIGHT, start: { x: 0, y: 0, scale: 1 }, scale: 1 },
        openMask: null,
    }),
    initialState: () => 'idle',
    entry: ['reveal'],
    effects: ['followPointer'],
    states: {
        idle: {
            on: {
                OPEN: { target: 'open', actions: ['lift', 'flyIn'] },
                SET_VIEW: { actions: ['setView'] },
            },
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
                SET_VIEW: { target: 'idle', actions: ['land', 'setView'] },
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
            /** Changes the layout, and moves everything from its old place to the new one. */
            setView({ scope, context, event: { view } }) {
                const moving = [
                    getPart(scope, 'intro'),
                    ...scope.queryAll(scope.selector(parts.photo)),
                ];
                const before = moving.map(element => ({
                    center: getCenter(element),
                    width: element.getBoundingClientRect().width,
                }));

                context.set('view', view);
                // it has to be in the new layout now, to be measured
                getPart(scope, 'root').dataset.view = view;
                window.scrollTo({ top: 0, behavior: 'instant' });
                // what is still on its way from the last change
                for (const element of moving) element.style.transform = '';

                const after = moving.map(element => ({
                    center: getCenter(element),
                    width: element.offsetWidth,
                }));
                for (const [index, element] of moving.entries()) {
                    const { x, y } = getDistance(after[index].center, before[index].center);
                    const scale = before[index].width / after[index].width;
                    animate(element, { x: [x, 0], y: [y, 0], scale: [scale, 1] }, flight);
                }
            },
            /** Moves the photo from the grid into the lightbox. */
            lift(params) {
                const { scope, context, event, refs } = params;
                context.set('value', event.value);
                const { item, photo, image } = getOpen(params);
                const lightbox = getPart(scope, 'lightbox');

                const from = photo.getBoundingClientRect();
                const center = getCenter(photo);
                photo.style.transform = '';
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
                refs.set('way', {
                    bend: bendBetween(from, to),
                    // it can be scaled by the hover, or be on its way between the views
                    start: {
                        ...getDistance(getCenter(lightbox), center),
                        scale: from.width / width,
                    },
                    scale: item.offsetWidth / width,
                });
            },
            flyIn(params) {
                const { bend, start } = params.refs.get('way');
                bendInFlight(params.refs.get('openMask')!, {
                    rest: BASE,
                    base: BASE_MOVING,
                    bend,
                    turn: 0.11,
                });
                animate(
                    getOpen(params).photo,
                    { x: [start.x, 0], y: [start.y, 0], scale: [start.scale, 1] },
                    flight
                );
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
                // now for this frame, and for Motion, which would write its last values again
                photo.style.transform = '';
                animate(photo, { x: 0, y: 0, scale: 1 }, { duration: 0 });
                image.style.clipPath = 'url(#photo-mask)';
                params.context.set('value', null);
            },
        },
        effects: {
            followPointer({ scope, state, context, refs }) {
                const root = getPart(scope, 'root');
                const plane = getPart(scope, 'plane');
                const mask = maskPath('photo-mask', bentRect(BASE, STRAIGHT));
                refs.set('openMask', maskPath('photo-mask-open', bentRect(BASE, STRAIGHT)));
                for (const image of scope.queryAll(scope.selector(parts.image))) {
                    image.style.clipPath = 'url(#photo-mask)';
                }

                const [planeX, planeY] = [trail(planeTrailing), trail(planeTrailing)];
                const [driftX, driftY, rotate, bendX, bendY] = Array.from({ length: 5 }, () =>
                    trail()
                );
                let target = { x: 0, y: 0 };
                let last = target;

                const follow = ({ clientX, clientY }: MouseEvent) => {
                    if (!state.matches('idle') || context.get('view') === 'grid') return;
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
                const { item, photo } = getOpen(params);
                const wayBack = getDistance(
                    getCenter(getPart(params.scope, 'lightbox')),
                    getCenter(item)
                );
                const flying = animate(photo, { ...wayBack, scale }, flight);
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
    { state, context, send, scope }: Service<PhotoGridSchema>,
    normalize: typeof normalizeProps
) {
    return {
        /** The photo in the lightbox, `null` puts it back. */
        setValue: (value: string | null) =>
            send(value === null ? { type: 'CLOSE' } : { type: 'OPEN', value }),
        setView: (view: View) => send({ type: 'SET_VIEW', view }),
        getRootProps: () =>
            normalize.element({ ...parts.root.attrs(scope.id), 'data-view': context.get('view') }),
        getIntroProps: () => normalize.element({ ...parts.intro.attrs(scope.id) }),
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
