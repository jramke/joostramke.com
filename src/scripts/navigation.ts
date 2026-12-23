// The menu: a Dialog, its panel opened and closed by GSAP. It lives in the layout and stays over
// client-side navigations.
import { createHotkeyStore } from '@zag-js/hotkeys';
import { gsap } from 'gsap';
import { mount } from 'html-primitives';
import { Dialog } from 'html-primitives/dialog';

const CURVED_IN = 'M 1 0 C -0.333 0.25 -0.333 0.75 1 1 L 1 1 L 1 0 Z';
const CURVED_OUT = 'M 0 0 C 1.333 0.25 1.333 0.75 0 1 L 1 1 L 1 0 Z';

// The panel is in view until its closing animation is over, so `hidden` is set here.
const NavDialog = Dialog.withParts({
    content: props => ({ ...props, hidden: undefined }),
});

let isOpen = false;
let isAnimating = false;
// asked to close while it still opens
let closeNext = false;

const dialog = mount('dialog', 'nav', ({ props, part }) =>
    new NavDialog({
        ...props,
        id: props.id,
        open: false,
        initialFocusEl: () => part('content'),
        onOpenChange: ({ open }) => (open ? show() : hide()),
    }).init()
)!;
const panel = dialog.part('content')!;
const toggleButton = dialog.part('trigger')!;
const openEdge = document.querySelector('#offcanvas-mask-open path');
const closeEdge = document.querySelector('#offcanvas-mask-close path');
const flat = closeEdge!.getAttribute('d')!;

function show() {
    if (isAnimating) return;
    isAnimating = true;
    setOpen(true);
    panel.hidden = false;

    gsap.set(openEdge, { attr: { d: CURVED_IN } });
    gsap.to(panel, { duration: 1.5, ease: 'elastic.out(0.6,0.7)', '--open-width': '0px' });
    gsap.to(panel, {
        duration: 1.2,
        ease: 'elastic.out(0.6,0.7)',
        '--x': 0,
        onComplete() {
            isAnimating = false;
            if (closeNext) hide();
        },
    });
}

function hide() {
    closeNext = isAnimating && isOpen;
    if (isAnimating) return;
    isAnimating = true;
    setOpen(false);

    gsap.killTweensOf(panel);
    gsap.timeline({
        onComplete() {
            isAnimating = false;
            panel.hidden = true;
            gsap.set(closeEdge, { attr: { d: flat } });
            gsap.set(panel, { clearProps: '--x,--open-width,--close-width' });
        },
    })
        .to(closeEdge, { duration: 1.05, ease: 'elastic.out(1,10)', attr: { d: CURVED_OUT } })
        .to(panel, { duration: 0.85, ease: 'elastic.out(.5,15)', '--x': 100 }, 0)
        .to(panel, { duration: 0.3, ease: 'elastic.out(0.1,5)', '--close-width': '0px' }, 0.2);
}

function setOpen(open: boolean) {
    isOpen = open;
    dialog.updateProps({ open });
    updateToggle();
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
    if ((event.target as Element).closest('a')) hide();
});

// Not `mod`: cmd + m would minimize the browser on a mac.
createHotkeyStore({ target: document }).register([
    { id: 'menu', hotkey: 'Shift+M', action: () => dialog.api.setOpen(!isOpen) },
    ...[...panel.querySelectorAll<HTMLElement>('[data-shortcut]')].map(link => ({
        id: link.getAttribute('href')!,
        hotkey: link.dataset.shortcut!,
        enabled: () => isOpen,
        action() {
            link.focus();
            link.click();
        },
    })),
]);

document.addEventListener('astro:after-swap', () => {
    for (const link of document.querySelectorAll('[data-nav-link]')) {
        const isCurrent = link.getAttribute('href') === location.pathname;
        if (isCurrent) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
});
