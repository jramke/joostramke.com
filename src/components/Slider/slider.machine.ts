// An endless list that scrolls, dragged with Blossom Carousel. Motion bends and shrinks its slides
// with the speed, and moves it a bit while the page scrolls.
import { Blossom } from '@blossom-carousel/core';
import { createAnatomy } from '@zag-js/anatomy';
import {
    createMachine,
    type EventObject,
    type Params,
    type Scope,
    type Service,
} from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';
import {
    animate,
    cancelFrame,
    frame,
    mix,
    motionValue,
    scroll,
    wrap,
    type MotionValue,
} from 'motion';
import { clamp } from '@/lib/utils';
import { maskPath } from '@/lib/mask';
import { expoOut, slowTrailing, trail } from '@/lib/timing';

const FLAT = 'M 1 0 C 1 0.25 1 0.75 1 1 L 0 1 C 0 0.75 0 0.25 0 0 Z';
const bentLeft = mix(
    FLAT,
    'M 1 0 C 0.85 0.25 0.85 0.75 1 1 L 0.15 1 C -0.05 0.75 -0.05 0.25 0.15 0 Z'
);
const bentRight = mix(
    FLAT,
    'M 0.85 0 C 1.05 0.25 1.05 0.75 0.85 1 L 0 1 C 0.15 0.75 0.15 0.25 0 0 Z'
);
/** The speed that bends the slides all the way, in pixels per frame. */
const MAX_SPEED = 40;
/** The same for a glide, which starts at its highest speed. */
const MAX_GLIDE_SPEED = 100;
/** How much smaller they are at that speed. */
const SHRINK = 0.16;

const parts = createAnatomy('slider', ['root', 'list', 'prevTrigger', 'nextTrigger']).build();

interface SliderSchema {
    /** It glides by itself, to the next slide or to the one with the focus. */
    state: 'idle' | 'gliding';
    props: { id: string };
    context: { loaded: boolean };
    refs: {
        /** How far it has glided so far, and where to. */
        glided: MotionValue<number>;
        goal: number;
        /** What is left of the pixels to move, `scrollLeft` can drop a part of one. */
        rest: number;
    };
    event: EventObject;
    action: string;
    effect: string;
}

const getRoot = (scope: Scope) => scope.query(scope.selector(parts.root))!;
const getList = (scope: Scope) => scope.query(scope.selector(parts.list))!;
const getSlideWidth = (list: HTMLElement) => list.firstElementChild!.clientWidth;
/** The width of all slides: scrolled by it, the list looks the same. */
const getRound = (list: HTMLElement) => getSlideWidth(list) * list.childElementCount;

/** Lets Blossom place the slides for this frame, the event of the browser comes in the next. */
const placeSlides = (list: HTMLElement) => list.dispatchEvent(new Event('scroll'));

function move({ scope, refs }: Params<SliderSchema>, distance: number) {
    const list = getList(scope);
    const rest = refs.get('rest') + distance;
    const pixels = Math.trunc(rest);
    refs.set('rest', rest - pixels);
    if (pixels === 0) return;
    const left = wrap(0, getRound(list), list.scrollLeft + pixels);
    list.scrollTo({ left, behavior: 'instant' });
    placeSlides(list);
}

function glide({ refs }: Params<SliderSchema>, distance: number) {
    const goal = refs.get('goal') + distance;
    refs.set('goal', goal);
    animate(refs.get('glided'), goal, { duration: 0.8, ease: expoOut });
}

export const machine = createMachine<SliderSchema>({
    context: ({ bindable }) => ({
        loaded: bindable(() => ({ defaultValue: false })),
    }),
    refs: () => ({ glided: motionValue(0), goal: 0, rest: 0 }),
    initialState: () => 'idle',
    effects: ['startCarousel', 'bendWithSpeed', 'moveWithPage', 'loadImages'],
    on: {
        STEP: { target: 'gliding', actions: ['glideByStep'] },
        FOCUS: { target: 'gliding', actions: ['stopGlide', 'glideToSlide'] },
        LOADED: { actions: ['setLoaded'] },
    },
    states: {
        idle: {},
        gliding: {
            effects: ['trackGlide'],
            on: {
                INTERRUPT: { target: 'idle', actions: ['stopGlide'] },
                ARRIVED: { target: 'idle' },
            },
        },
    },
    implementations: {
        actions: {
            setLoaded: ({ context }) => context.set('loaded', true),
            glideByStep: params =>
                glide(params, params.event.direction * getSlideWidth(getList(params.scope))),
            glideToSlide(params) {
                const { left, width } = params.event.slide.getBoundingClientRect();
                glide(params, left + width / 2 - getList(params.scope).clientWidth / 2);
            },
            stopGlide({ refs }) {
                refs.get('glided').stop();
                refs.set('goal', refs.get('glided').get());
            },
        },
        effects: {
            startCarousel({ scope }) {
                const list = getList(scope);
                const carousel = Blossom(list, { repeat: true });
                carousel.init();

                // Its padding leaves the list no content width, so Blossom never sees it resize. This
                // event makes it measure. The slides it moved behind the end would count as well, so
                // they go back.
                const resize = new ResizeObserver(() => {
                    for (const slide of list.children) (slide as HTMLElement).style.translate = '';
                    list.dispatchEvent(new Event('slotchange'));
                });
                resize.observe(getRoot(scope));

                // Blossom places the slides before it starts over, so it has to place them again right
                // after.
                let last = list.scrollLeft;
                const placeAgain = () => {
                    const isOver = Math.abs(list.scrollLeft - last) > getRound(list) / 2;
                    last = list.scrollLeft;
                    if (isOver) placeSlides(list);
                };
                list.addEventListener('scroll', placeAgain);

                // the first slide starts in the middle, now its center does
                list.scrollTo({ left: getSlideWidth(list) / 2, behavior: 'instant' });
                return () => {
                    list.removeEventListener('scroll', placeAgain);
                    resize.disconnect();
                    carousel.destroy();
                };
            },
            bendWithSpeed({ scope, state }) {
                const list = getList(scope);
                const mask = maskPath('slider-mask', FLAT);
                for (const image of list.querySelectorAll<HTMLElement>('[data-flip-id]')) {
                    image.style.clipPath = 'url(#slider-mask)';
                }

                const bend = trail();
                bend.on('change', amount => {
                    mask.setAttribute('d', amount > 0 ? bentLeft(amount) : bentRight(-amount));
                    list.style.setProperty('--slide-scale', `${1 - Math.abs(amount) * SHRINK}`);
                });

                let last = list.scrollLeft;
                const measure = () => {
                    const half = getRound(list) / 2;
                    // it starts over after the last slide, which is no movement
                    const speed = wrap(-half, half, list.scrollLeft - last);
                    last = list.scrollLeft;
                    const max = state.matches('gliding') ? MAX_GLIDE_SPEED : MAX_SPEED;
                    bend.set(clamp(speed / max, -1, 1));
                };
                frame.update(measure, true);
                return () => cancelFrame(measure);
            },
            /** One slide further while it scrolls through the page. */
            moveWithPage(params) {
                const list = getList(params.scope);
                const progress = trail(slowTrailing);
                const unsubscribe = progress.on('change', value => {
                    const distance = (value - progress.getPrevious()!) * getSlideWidth(list);
                    // it would take the list out of the hand
                    if (!list.matches(':active')) move(params, distance);
                });
                const stop = scroll((amount: number) => progress.set(amount), {
                    target: list,
                    offset: ['start end', 'end start'],
                });
                return () => {
                    stop();
                    unsubscribe();
                };
            },
            /** It fades in once every image is there. */
            loadImages({ scope, send }) {
                const images = [...getList(scope).querySelectorAll('img')];
                void Promise.all([
                    new Promise(resolve => setTimeout(resolve, 400)),
                    // one that fails to load doesn't hold back the others
                    ...images.map(image => image.decode().catch(() => {})),
                ]).then(() => send({ type: 'LOADED' }));
            },
            trackGlide(params) {
                const { scope, refs, send } = params;
                const list = getList(scope);
                const glided = refs.get('glided');
                const interrupt = () => send({ type: 'INTERRUPT' });
                const unsubscribe = [
                    glided.on('change', value => move(params, value - glided.getPrevious()!)),
                    glided.on('animationComplete', () => send({ type: 'ARRIVED' })),
                ];
                list.addEventListener('pointerdown', interrupt);
                list.addEventListener('wheel', interrupt, { passive: true });
                return () => {
                    glided.stop();
                    for (const stop of unsubscribe) stop();
                    list.removeEventListener('pointerdown', interrupt);
                    list.removeEventListener('wheel', interrupt);
                };
            },
        },
    },
});

export function connect(
    { context, send, scope }: Service<SliderSchema>,
    normalize: typeof normalizeProps
) {
    // An extra for the mouse: the list scrolls on its own, and to the link that has the focus.
    const getStepProps = (direction: number) => ({
        type: 'button' as const,
        'aria-hidden': true,
        tabIndex: -1,
        // the focus stays where it is
        onMouseDown: (event: { preventDefault(): void }) => event.preventDefault(),
        onClick: () => send({ type: 'STEP', direction }),
    });

    return {
        getRootProps: () =>
            normalize.element({
                ...parts.root.attrs(scope.id),
                'data-loading': context.get('loaded') ? undefined : '',
            }),
        getListProps: () =>
            normalize.element({
                ...parts.list.attrs(scope.id),
                role: 'list',
                onFocus({ target }) {
                    const slide = target as unknown as HTMLElement;
                    if (slide.matches(':focus-visible')) send({ type: 'FOCUS', slide });
                },
            }),
        getPrevTriggerProps: () =>
            normalize.button({ ...parts.prevTrigger.attrs(scope.id), ...getStepProps(-1) }),
        getNextTriggerProps: () =>
            normalize.button({ ...parts.nextTrigger.attrs(scope.id), ...getStepProps(1) }),
    };
}
