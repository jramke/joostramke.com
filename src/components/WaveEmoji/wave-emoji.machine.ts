// An emoji that waves once, then leans towards the pointer. A click makes it wave again. Every fifth
// one is a high five, a bunch of small hands flies out of it, and so is waving with the mouse.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Scope, type Service } from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';
import { animate } from 'motion';
import { quadOut } from '@/lib/timing';

const CLICKS = 5;
const HANDS = 14;
/** Waving with the mouse: this many turns in this many milliseconds, each this many pixels apart. */
const TURNS = 6;
const TURNS_TIME = 1500;
const TURN_DISTANCE = 60;

const parts = createAnatomy('waveEmoji', ['root']).build();

interface WaveEmojiSchema {
    state: 'waving' | 'leaning';
    props: { id: string };
    refs: { clicks: number };
    event: EventObject;
    action: string;
    effect: string;
}

const getRoot = (scope: Scope) => scope.query(scope.selector(parts.root))!;

const between = (min: number, max: number) => min + Math.random() * (max - min);

function highFive(scope: Scope) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const emoji = getRoot(scope) as HTMLImageElement;
    const { left, top, width } = emoji.getBoundingClientRect();
    for (let index = 0; index < HANDS; index++) {
        // no copy of the emoji: it would have its marker
        const hand = new Image(width, width);
        hand.src = emoji.src;
        hand.alt = '';
        hand.className = 'pointer-events-none fixed z-60';
        hand.style.left = `${left}px`;
        hand.style.top = `${top}px`;
        document.body.append(hand);
        const height = between(60, 160);
        const duration = between(1, 1.5);
        void animate(
            hand,
            {
                x: between(-150, 150),
                y: [0, -height, between(80, 200)],
                rotate: between(-220, 220),
                scale: [0.4, between(0.8, 1.4), 0.8],
                opacity: [1, 1, 0],
            },
            {
                duration,
                ease: 'linear',
                y: { duration, times: [0, 0.4, 1], ease: ['easeOut', 'easeIn'] },
            }
        ).then(() => hand.remove());
    }
}

export const machine = createMachine<WaveEmojiSchema>({
    refs: () => ({ clicks: 0 }),
    initialState: () => 'waving',
    on: {
        CLICK: { target: 'waving', reenter: true, actions: ['countClick'] },
    },
    states: {
        waving: {
            effects: ['wave'],
            on: { WAVED: { target: 'leaning' } },
        },
        leaning: {
            effects: ['lean', 'watchForWave'],
            on: { WAVE_BACK: { target: 'waving', actions: ['highFive'] } },
        },
    },
    implementations: {
        actions: {
            countClick({ scope, refs }) {
                const clicks = (refs.get('clicks') + 1) % CLICKS;
                refs.set('clicks', clicks);
                if (clicks === 0) highFive(scope);
            },
            highFive: ({ scope }) => highFive(scope),
        },
        effects: {
            wave({ scope, send }) {
                const times = [0, 0.15, 0.35, 0.55, 0.75, 0.95];
                const duration = times.at(-1)!;
                const waving = animate(
                    getRoot(scope),
                    { rotate: [null, -25, 20, -15, 15, 0] },
                    { duration, times: times.map(time => time / duration), ease: quadOut }
                );
                let isLeft = false;
                // also when a click starts it again
                void waving.then(() => {
                    if (!isLeft) send({ type: 'WAVED' });
                });
                return () => {
                    isLeft = true;
                    waving.stop();
                };
            },
            lean({ scope }) {
                const emoji = getRoot(scope);
                const lean = ({ clientX }: MouseEvent) => {
                    const fromCenter = (clientX - innerWidth / 2) / innerWidth;
                    animate(
                        emoji,
                        { rotate: (fromCenter * 180) / Math.PI },
                        { type: 'spring', stiffness: 400, damping: 32 }
                    );
                };
                addEventListener('mousemove', lean);
                return () => removeEventListener('mousemove', lean);
            },
            watchForWave({ send }) {
                let direction = 1;
                /** How far it got in that direction. */
                let furthest: number | undefined;
                let turns: number[] = [];
                const watch = ({ clientX, buttons, timeStamp }: MouseEvent) => {
                    // it drags something
                    if (buttons) return;
                    furthest ??= clientX;
                    const distance = (clientX - furthest) * direction;
                    if (distance > 0) furthest = clientX;
                    if (distance > -TURN_DISTANCE) return;

                    direction *= -1;
                    furthest = clientX;
                    turns = [...turns, timeStamp].filter(time => timeStamp - time < TURNS_TIME);
                    if (turns.length >= TURNS) send({ type: 'WAVE_BACK' });
                };
                addEventListener('mousemove', watch);
                return () => removeEventListener('mousemove', watch);
            },
        },
    },
});

export const connect = (
    { scope, send }: Service<WaveEmojiSchema>,
    normalize: typeof normalizeProps
) => ({
    getRootProps: () =>
        normalize.element({
            ...parts.root.attrs(scope.id),
            onClick: () => send({ type: 'CLICK' }),
        }),
});
