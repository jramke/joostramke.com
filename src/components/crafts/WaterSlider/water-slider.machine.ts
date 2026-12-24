// A slider that floods its image: the ripples grow, the image changes below them, they calm down.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Scope, type Service } from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';
import { wrap } from 'motion';
import { createWater, DURATION } from './water';

/** How long an image stays, in milliseconds. */
const PAUSE = 5000;

const parts = createAnatomy('waterSlider', [
    'root',
    'canvas',
    'prevTrigger',
    'nextTrigger',
    'indicatorGroup',
    'indicator',
]).build();

interface WaterSliderSchema {
    /** While the ripples grow it takes no other image. */
    state: 'idle' | 'flooding';
    props: {
        id: string;
        slides: { src: string; alt: string }[];
        /** The image of the ripples. */
        displacement: string;
    };
    context: { index: number };
    refs: { water: Awaited<ReturnType<typeof createWater>> | undefined };
    event: EventObject;
    action: string;
    effect: string;
    guard: string;
}

const getRoot = (scope: Scope) => scope.query(scope.selector(parts.root))!;
const getCanvas = (scope: Scope) => scope.query<HTMLCanvasElement>(scope.selector(parts.canvas))!;

export const machine = createMachine<WaterSliderSchema>({
    context: ({ bindable }) => ({
        index: bindable(() => ({ defaultValue: 0 })),
    }),
    refs: () => ({ water: undefined }),
    initialState: () => 'idle',
    effects: ['draw'],
    states: {
        idle: {
            effects: ['autoplay'],
            on: { GO: { guard: 'isOther', target: 'flooding', actions: ['setIndex', 'flood'] } },
        },
        flooding: {
            effects: ['waitForImage'],
            on: { CHANGED: { target: 'idle' } },
        },
    },
    implementations: {
        guards: {
            isOther: ({ context, event }) => event.index !== context.get('index'),
        },
        actions: {
            setIndex: ({ context, event }) => context.set('index', event.index),
            flood: ({ context, refs }) => refs.get('water')?.flood(context.get('index')),
        },
        effects: {
            draw({ scope, prop, context, refs }) {
                let isGone = false;
                createWater(
                    getCanvas(scope),
                    prop('slides').map(({ src }) => src),
                    prop('displacement')
                ).then(
                    water => {
                        if (isGone) return water.destroy();
                        water.show(context.get('index'));
                        refs.set('water', water);
                    },
                    // without WebGL the first image stays
                    error => console.warn(error)
                );
                return () => {
                    isGone = true;
                    refs.get('water')?.destroy();
                };
            },
            /** Only while it is visible. */
            autoplay({ scope, context, prop, send }) {
                if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
                let timer: ReturnType<typeof setTimeout> | undefined;
                const observer = new IntersectionObserver(([entry]) => {
                    clearTimeout(timer);
                    if (!entry.isIntersecting) return;
                    timer = setTimeout(() => {
                        send({
                            type: 'GO',
                            index: wrap(0, prop('slides').length, context.get('index') + 1),
                        });
                    }, PAUSE);
                });
                observer.observe(getRoot(scope));
                return () => {
                    clearTimeout(timer);
                    observer.disconnect();
                };
            },
            waitForImage({ send }) {
                const timer = setTimeout(() => send({ type: 'CHANGED' }), DURATION * 1000);
                return () => clearTimeout(timer);
            },
        },
    },
});

export function connect(
    { context, prop, scope, send }: Service<WaterSliderSchema>,
    normalize: typeof normalizeProps
) {
    const index = context.get('index');
    const slides = prop('slides');
    const getStepProps = (label: string, step: number) => ({
        type: 'button' as const,
        'aria-label': label,
        onClick: () => send({ type: 'GO', index: wrap(0, slides.length, index + step) }),
    });

    return {
        getRootProps: () =>
            normalize.element({
                ...parts.root.attrs(scope.id),
                role: 'group',
                'aria-roledescription': 'carousel',
                'aria-label': 'Water slider',
            }),
        getCanvasProps: () =>
            normalize.element({
                ...parts.canvas.attrs(scope.id),
                role: 'img',
                'aria-label': slides[index].alt,
            }),
        getPrevTriggerProps: () =>
            normalize.button({
                ...parts.prevTrigger.attrs(scope.id),
                ...getStepProps('Previous image', -1),
            }),
        getNextTriggerProps: () =>
            normalize.button({
                ...parts.nextTrigger.attrs(scope.id),
                ...getStepProps('Next image', 1),
            }),
        getIndicatorGroupProps: () =>
            normalize.element({
                ...parts.indicatorGroup.attrs(scope.id),
                style: { '--index': index },
            }),
        getIndicatorProps: (props: { index: number }) =>
            normalize.button({
                ...parts.indicator.attrs(scope.id),
                type: 'button',
                'data-index': props.index,
                'aria-label': `Image ${Number(props.index) + 1}`,
                'aria-current': Number(props.index) === index,
                onClick: () => send({ type: 'GO', index: Number(props.index) }),
            }),
    };
}
