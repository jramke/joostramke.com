// Client-side navigation: only <main> is swapped, the layout around it keeps its state. The old page
// blurs out, the new one in, and the thumbnail of a project flies to its page.
import { gsap } from 'gsap';
import { swapFunctions } from 'astro:transitions/client';
import { bendBetween, boundsOf, Flip, smoothIn } from './flip';
import { bentRect, maskPath, type Bend } from './mask';

const DURATION = 0.8;
const STRAIGHT: Bend = { left: 0, bottom: 0, right: 0, top: 0 };

const shown = { opacity: 1, filter: 'blur(0)' };
const blurred = { opacity: 0, filter: 'blur(6px)' };
// the curve of Svelte's `cubicInOut`
const easing = 'cubic-bezier(0.65, 0, 0.35, 1)';

const getMain = () => document.querySelector('main')!;

let clone: HTMLElement | undefined;

document.addEventListener('astro:before-preparation', event => {
    const slug = event.to.pathname.match(/^\/projects\/([^/]+)$/)?.[1];
    if (slug) liftThumbnail(slug);

    const load = event.loader;
    event.loader = async () => {
        const leaving = getMain().animate([shown, blurred], {
            duration: 150,
            easing,
            fill: 'forwards',
        });
        await Promise.all([load(), leaving.finished]);
    };
});

document.addEventListener('astro:before-swap', event => {
    const { newDocument } = event;
    event.swap = () => {
        swapFunctions.deselectScripts(newDocument);
        swapFunctions.swapRootAttributes(newDocument);
        swapFunctions.swapHeadElements(newDocument);
        swapFunctions.swapBodyElement(newDocument.querySelector('main')!, getMain());
        document.querySelector<HTMLElement>('[data-elastic]')!.hidden =
            newDocument.querySelector<HTMLElement>('[data-elastic]')!.hidden;
        (document.activeElement as HTMLElement | null)?.blur();
    };
});

document.addEventListener('astro:after-swap', () => {
    getMain().animate([blurred, shown], { duration: 275, easing });
    landThumbnail();
});

/** Puts a copy of the thumbnail over it, outside of <main>. */
function liftThumbnail(slug: string) {
    clone?.remove();
    clone = undefined;
    const thumbnail = document.querySelector<HTMLElement>(
        `[data-flip-id="thumbnail-${CSS.escape(slug)}"]:not(.flip-target, .flip-none)`
    );
    if (!thumbnail) return;

    // a plain element: a copied <hover-image> would follow the pointer and hide itself
    const inner = document.createElement('div');
    inner.style.cssText = thumbnail.style.cssText;
    inner.append(...[...thumbnail.childNodes].map(node => node.cloneNode(true)));
    clone = document.createElement('div');
    clone.className = 'flip-clone';
    clone.setAttribute('data-flip-id', thumbnail.getAttribute('data-flip-id')!);
    clone.append(inner);
    Flip.fit(clone, thumbnail, { absolute: true });
    gsap.set(inner, { x: 0, y: scrollY });
    document.body.append(clone);
    gsap.set(thumbnail, { display: 'none' });
    // the hover image is tilted by its movement
    gsap.to(inner, { scale: 1, rotate: 0 });
}

/** Moves the copy to where the new page has the thumbnail, bending its sides on the way. */
function landThumbnail() {
    const flying = clone;
    clone = undefined;
    if (!flying) return;
    const target = document.querySelector('.flip-target');
    if (!target) return flying.remove();

    // the new page starts at the top
    gsap.set(flying.firstElementChild, { clearProps: 'all' });
    target.classList.add('targeting');
    const state = Flip.getState(target);

    const mask = maskPath('flip-mask', bentRect(0, STRAIGHT));
    flying.style.clipPath = 'url(#flip-mask)';
    const bend = bendBetween(flying.getBoundingClientRect(), boundsOf(state));
    gsap.to(mask, { attr: { d: bentRect(0.08, bend) } });
    gsap.to(mask, { attr: { d: bentRect(0, STRAIGHT) }, delay: 0.1 });

    Flip.to(state, {
        targets: flying,
        duration: DURATION,
        absolute: true,
        ease: smoothIn,
        onComplete() {
            target.classList.remove('targeting');
            flying.remove();
        },
    });
}
