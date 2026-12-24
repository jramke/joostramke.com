// The links to the main pages. They stay over client-side navigations, and mark the current page.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Service } from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';

const parts = createAnatomy('navigation', ['link']).build();

interface NavigationSchema {
    state: 'idle';
    props: { id: string; defaultPath: string };
    context: { path: string };
    event: EventObject;
    effect: string;
}

export const machine = createMachine<NavigationSchema>({
    context: ({ bindable, prop }) => ({
        path: bindable(() => ({ defaultValue: prop('defaultPath') })),
    }),
    initialState: () => 'idle',
    effects: ['trackPath'],
    states: { idle: {} },
    implementations: {
        effects: {
            trackPath({ context }) {
                const update = () => context.set('path', location.pathname);
                document.addEventListener('astro:after-swap', update);
                return () => document.removeEventListener('astro:after-swap', update);
            },
        },
    },
});

export const connect = (
    { context, scope }: Service<NavigationSchema>,
    normalize: typeof normalizeProps
) => ({
    getLinkProps: ({ value }: { value: string }) =>
        normalize.element({
            ...parts.link.attrs(scope.id),
            'data-value': value,
            'aria-current': context.get('path') === value ? 'page' : undefined,
        }),
});
