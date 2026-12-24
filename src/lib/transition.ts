// Client-side navigation: only <main> is swapped, the layout around it keeps its state. The old page
// blurs out, the new one in, and the thumbnail of a project flies to its page.
import { swapFunctions } from 'astro:transitions/client';
import { Markers } from 'html-primitives';
import { animate } from 'motion';
import { bendBetween, bendInFlight, bentRect, maskPath, STRAIGHT } from './mask';
import { flight } from './timing';

const shown = { opacity: 1, filter: 'blur(0)' };
const blurred = { opacity: 0, filter: 'blur(6px)' };
// the curve of Svelte's `cubicInOut`
const easing = 'cubic-bezier(0.65, 0, 0.35, 1)';

const getMain = (doc = document) => doc.querySelector('main')!;
const getFooter = (doc = document) => new Markers('footer', 'footer', doc).part('root')!;

/** The copy on its way, and the markers of the thumbnail: `source` in a list, `target` on its page. */
let flying: { clone: HTMLElement; thumbnail: Markers } | undefined;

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
        // torph puts its styles into the head once, the new page doesn't have them
        const torphStyles = document.head.querySelector('style[data-torph]');
        swapFunctions.swapHeadElements(newDocument);
        if (torphStyles) document.head.append(torphStyles);
        swapFunctions.swapBodyElement(getMain(newDocument), getMain());
        getFooter().hidden = getFooter(newDocument).hidden;
        (document.activeElement as HTMLElement | null)?.blur();
    };
});

document.addEventListener('astro:after-swap', () => {
    getMain().animate([blurred, shown], { duration: 275, easing });
    void landThumbnail();
});

/** Puts a copy of the thumbnail over it, outside of <main>. */
function liftThumbnail(slug: string) {
    flying?.clone.remove();
    flying = undefined;
    const thumbnail = new Markers('thumbnail', slug);
    const source = thumbnail.part('source');
    if (!source?.checkVisibility()) return;

    // a new element around the image: a copy of the thumbnail would keep its place and be hidden
    const clone = document.createElement('div');
    clone.className = 'flip-clone fixed';
    clone.append(...[...source.childNodes].map(node => node.cloneNode(true)));
    place(clone, source.getBoundingClientRect());
    document.body.append(clone);
    source.style.display = 'none';
    flying = { clone, thumbnail };
}

/** Moves the copy to where the new page has the thumbnail, bending its sides on the way. */
async function landThumbnail() {
    if (!flying) return;
    const { clone, thumbnail } = flying;
    flying = undefined;
    const target = thumbnail.part('target');
    if (!target) return clone.remove();

    target.classList.add('targeting');
    const from = clone.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    // from here on it scrolls with the new page
    clone.classList.replace('fixed', 'absolute');
    from.y += scrollY;
    to.y += scrollY;
    place(clone, from);

    const mask = maskPath('flip-mask', bentRect(0, STRAIGHT));
    clone.style.clipPath = 'url(#flip-mask)';
    bendInFlight(mask, { rest: 0, base: 0.08, bend: bendBetween(from, to), turn: 0.1 });

    const { left, top, width, height } = to;
    await animate(clone, { left, top, width, height }, flight);
    target.classList.remove('targeting');
    clone.remove();
}

function place({ style }: HTMLElement, { left, top, width, height }: DOMRect) {
    style.left = `${left}px`;
    style.top = `${top}px`;
    style.width = `${width}px`;
    style.height = `${height}px`;
}
