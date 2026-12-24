// A menu whose submenus stay open while the mouse is on its way to them. An invisible shape between the
// mouse and the submenu covers the other items: it is a part of the item, so the mouse doesn't leave it.
import { createAnatomy } from '@zag-js/anatomy';
import { createMachine, type EventObject, type Scope, type Service } from '@zag-js/core';
import type { normalizeProps } from 'html-primitives';

/** How far the shape sticks out above and below the submenu. */
const PADDING = 5;
/** Its curves: how much of the width is left where they bend, and how far in that is. */
const CURVE_X = 0.9;
const CURVE_Y = 15;

const parts = createAnatomy('safetyTriangle', [
    'root',
    'item',
    'trigger',
    'area',
    'submenu',
]).build();

interface ItemProps {
    value: string;
}

interface SafetyTriangleSchema {
    state: 'idle';
    props: { id: string };
    context: { open: string | null };
    event: EventObject;
    action: string;
}

const find = (scope: Scope, part: keyof typeof parts, value: string) =>
    scope.query(`${scope.selector(parts[part])}[data-value="${value}"]`)!;

export const machine = createMachine<SafetyTriangleSchema>({
    context: ({ bindable }) => ({
        open: bindable<string | null>(() => ({ defaultValue: null })),
    }),
    initialState: () => 'idle',
    on: {
        OPEN: { actions: ['open'] },
        POINT: { actions: ['open', 'drawArea'] },
        ARRIVE: { actions: ['clearArea'] },
        CLOSE: { actions: ['clearArea', 'close'] },
    },
    states: { idle: {} },
    implementations: {
        actions: {
            open: ({ context, event }) => context.set('open', event.value),
            close: ({ context }) => context.set('open', null),
            drawArea({ scope, event }) {
                const submenu = find(scope, 'submenu', event.value);
                // it opens with this very event
                submenu.hidden = false;
                const menu = scope.query(scope.selector(parts.root))!.getBoundingClientRect();
                const trigger = find(scope, 'trigger', event.value).getBoundingClientRect();
                const { left, top, bottom } = submenu.getBoundingClientRect();
                const { clientX } = event;
                const curveX = clientX + (left - clientX) * CURVE_X;

                // in the menu, without its border
                const at = (x: number, y: number) => `${x - menu.left - 1} ${y - menu.top - 1}`;

                // two shapes, above and below the trigger, which stays free
                const d = [
                    [trigger.top, top - PADDING, CURVE_Y],
                    [trigger.bottom, bottom + PADDING, -CURVE_Y],
                ]
                    .map(([start, end, curve]) => {
                        return `M ${at(clientX, start)} Q ${at(curveX, end + curve)} ${at(left, end)} L ${at(left, start)} Z`;
                    })
                    .join(' ');
                find(scope, 'area', event.value).firstElementChild!.setAttribute('d', d);
            },
            clearArea: ({ scope, event }) =>
                find(scope, 'area', event.value).firstElementChild!.removeAttribute('d'),
        },
    },
});

export function connect(
    { context, scope, send }: Service<SafetyTriangleSchema>,
    normalize: typeof normalizeProps
) {
    const isOpen = (value: string) => context.get('open') === value;
    const getSubmenuId = (value: string) => `${scope.id}-${value.toLowerCase()}`;

    return {
        getRootProps: () => normalize.element({ ...parts.root.attrs(scope.id) }),
        getItemProps: ({ value }: ItemProps) =>
            normalize.element({
                ...parts.item.attrs(scope.id),
                'data-value': value,
                onPointerLeave({ pointerType }) {
                    if (pointerType === 'mouse') send({ type: 'CLOSE', value });
                },
                onBlur({ currentTarget, relatedTarget }) {
                    if (!currentTarget.contains(relatedTarget as Node | null))
                        send({ type: 'CLOSE', value });
                },
                onKeyDown({ key }) {
                    if (key !== 'Escape' || !isOpen(value)) return;
                    find(scope, 'trigger', value).focus();
                    send({ type: 'CLOSE', value });
                },
            }),
        getTriggerProps: ({ value }: ItemProps) =>
            normalize.button({
                ...parts.trigger.attrs(scope.id),
                'data-value': value,
                type: 'button',
                'aria-expanded': isOpen(value),
                'aria-controls': getSubmenuId(value),
                onPointerMove({ pointerType, clientX }) {
                    if (pointerType === 'mouse') send({ type: 'POINT', value, clientX });
                },
                onClick: () => send({ type: 'OPEN', value }),
            }),
        getAreaProps: ({ value }: ItemProps) =>
            normalize.element({ ...parts.area.attrs(scope.id), 'data-value': value }),
        getSubmenuProps: ({ value }: ItemProps) =>
            normalize.element({
                ...parts.submenu.attrs(scope.id),
                'data-value': value,
                id: getSubmenuId(value),
                hidden: !isOpen(value),
                onPointerEnter: () => send({ type: 'ARRIVE', value }),
            }),
    };
}
