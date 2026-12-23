// An emoji that waves once, then leans towards the pointer.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Scope, type Service } from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';
import { animate } from 'motion';
import { quadOut } from '@/lib/timing';

const parts = createAnatomy('waveEmoji', ['root']).build();

interface WaveEmojiSchema {
    state: 'waving' | 'leaning';
    props: { id: string };
    event: EventObject;
    effect: string;
}

const getRoot = (scope: Scope) => scope.query(scope.selector(parts.root))!;

export const machine = createMachine<WaveEmojiSchema>({
    initialState: () => 'waving',
    states: {
        waving: {
            effects: ['wave'],
            on: { WAVED: { target: 'leaning' } },
        },
        leaning: {
            effects: ['lean'],
        },
    },
    implementations: {
        effects: {
            wave({ scope, send }) {
                const times = [0, 0.15, 0.35, 0.55, 0.75, 0.95];
                const duration = times.at(-1)!;
                const waving = animate(
                    getRoot(scope),
                    { rotate: [0, -25, 20, -15, 15, 0] },
                    { duration, times: times.map(time => time / duration), ease: quadOut }
                );
                void waving.then(() => send({ type: 'WAVED' }));
                return () => waving.stop();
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
        },
    },
});

export const connect = ({ scope }: Service<WaveEmojiSchema>, normalize: typeof normalizeProps) => ({
    getRootProps: () => normalize.element({ ...parts.root.attrs(scope.id) }),
});
