// The menu: a Dialog whose panel Motion moves. It lives in the layout and stays over client-side
// navigations.
import { createHotkeyStore } from '@zag-js/hotkeys';
import { mount } from 'html-primitives';
import { Dialog } from 'html-primitives/dialog';
import { Select } from 'html-primitives/select';
import { animate, mix, motionValue, styleEffect } from 'motion';
import { TextMorph } from 'torph';
import { expoOut } from '@/lib/timing';

const FLAT = 'M 0 0 C 0 0.25 0 0.75 0 1 L 1 1 L 1 0 Z';
const CURVED = 'M 0 0 C 1.333 0.25 1.333 0.75 0 1 L 1 1 L 1 0 Z';

// The panel is in view until its closing animation is over, so `hidden` is set here.
const NavDialog = Dialog.withParts({
    content: props => ({ ...props, hidden: undefined }),
});

let isOpen = false;

const dialog = mount('dialog', 'nav', ({ props, part }) =>
    new NavDialog({
        ...props,
        id: props.id,
        initialFocusEl: () => part('content'),
        onOpenChange({ open }) {
            isOpen = open;
            updateToggle();
            toggleButton.ariaLabel = open ? 'Close menu' : 'Open menu';
            toggleText.update(open ? 'close' : 'menu');
            if (open) slideIn();
            else void slideOut();
        },
    }).init()
)!;
const panel = dialog.part('content')!;
const toggleButton = dialog.part('trigger')!;
const toggleText = new TextMorph({
    element: toggleButton.querySelector<HTMLElement>('[data-toggle-text]')!,
});
toggleText.update('menu');

/** How far the panel is out of view, in percent of its width. */
const x = motionValue(100);
/** How far its edge caves in, 0 to 1. */
const bend = motionValue(0);
styleEffect(panel, { '--x': x });
const closeEdge = document.querySelector('#offcanvas-mask-close path')!;
const curve = mix(FLAT, CURVED);
bend.on('change', amount => closeEdge.setAttribute('d', curve(amount)));

function slideIn() {
    panel.hidden = false;
    const spring = { type: 'spring', stiffness: 53, damping: 11.5 } as const;
    // from the start it is as fast as an elastic ease
    const velocity = x.get() === 100 ? -580 : x.getVelocity();
    animate(x, 0, { ...spring, velocity });
    animate(bend, 0, spring);
    animate(panel, { '--close-width': '100px' }, spring);
    animate(panel, { '--open-width': '0px' }, { type: 'spring', stiffness: 75, damping: 13.5 });
}

async function slideOut() {
    animate(bend, 1, { duration: 1.05, ease: expoOut });
    animate(panel, { '--close-width': '0px' }, { duration: 0.3, delay: 0.2, ease: expoOut });
    await animate(x, 100, { duration: 0.85, ease: expoOut });
    // it opened again on its way out
    if (isOpen) return;

    panel.hidden = true;
    animate(panel, { '--open-width': '100px', '--close-width': '100px' }, { duration: 0 });
    bend.jump(0);
}

// On small screens the button is always there, on others it replaces the links once they are gone.
const small = matchMedia('(width < 623px)');
function updateToggle() {
    toggleButton.hidden = !(small.matches || scrollY > 100 || isOpen);
}
updateToggle();
small.addEventListener('change', updateToggle);
addEventListener('scroll', updateToggle, { passive: true });

panel.addEventListener('click', event => {
    if ((event.target as Element).closest('a')) dialog.api.setOpen(false);
});

const shortcuts = [
    {
        id: 'menu',
        hotkey: 'M',
        action: () => dialog.api.setOpen(!isOpen),
        // once per press, also when the key is held
        options: { requireReset: true },
    },
    ...[...panel.querySelectorAll<HTMLElement>('[data-shortcut]')].map(link => ({
        id: link.getAttribute('href')!,
        hotkey: link.dataset.shortcut!,
        enabled: () => isOpen,
        action() {
            link.focus();
            link.click();
        },
    })),
];
const hotkeys = createHotkeyStore({ target: document });

function applyShortcutMode(mode: string) {
    for (const { id } of shortcuts) hotkeys.unregister(id);
    if (mode !== 'off') {
        const prefix = mode === 'shift' ? 'Shift+' : '';
        hotkeys.register(
            shortcuts.map(shortcut => ({ ...shortcut, hotkey: prefix + shortcut.hotkey }))
        );
    }
    for (const keyboard of document.querySelectorAll<HTMLElement>('[data-keyboard]')) {
        keyboard.hidden = mode === 'off';
        keyboard.querySelector<HTMLElement>('[data-keyboard-shift]')!.hidden = mode !== 'shift';
    }
}

const STORAGE_KEY = 'shortcuts';
let mode = 'single';
// a browser can block the storage, then the choice lasts until the page is closed
try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'shift' || stored === 'off') mode = stored;
} catch {}
applyShortcutMode(mode);

// the select in the footer
mount('select', 'shortcuts', ({ props }) =>
    new Select({
        ...props,
        defaultValue: [mode],
        onValueChange({ value: [value] }) {
            applyShortcutMode(value!);
            try {
                localStorage.setItem(STORAGE_KEY, value!);
            } catch {}
        },
    }).init()
);

document.addEventListener('astro:after-swap', () => {
    for (const link of document.querySelectorAll('[data-nav-link]')) {
        const isCurrent = link.getAttribute('href') === location.pathname;
        if (isCurrent) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
});
