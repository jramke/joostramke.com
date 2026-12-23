// The top edge of the footer sticks to the pointer that crosses it, and snaps back.
import { gsap } from 'gsap';
import { maskPath } from './mask';

const EDGE = 100;

const root = document.querySelector<HTMLElement>('[data-elastic]')!;
const footer = root.firstElementChild as HTMLElement;
const area = root.querySelector<HTMLElement>('[data-elastic-area]')!;

let width = 0;
let height = 0;
let isStuck = false;
let lastSide = 0;

const path = maskPath('elastic-mask', '', 'userSpaceOnUse');
footer.style.clipPath = 'url(#elastic-mask)';

const edge = (x = width / 2, y = EDGE) =>
    `M0,${EDGE} Q${x},${y} ${width},${EDGE} L ${width} ${height} L 0 ${height} Z`;

// also when the footer shows again after the gallery, which has none
new ResizeObserver(() => {
    width = footer.clientWidth;
    height = footer.clientHeight;
    gsap.killTweensOf(path);
    gsap.set(path, { attr: { d: edge() } });
}).observe(footer);

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    area.addEventListener('mousemove', ({ offsetX, offsetY }) => {
        const side = Math.sign(offsetY - EDGE);
        if (lastSide && lastSide !== side) isStuck = true;
        lastSide = side;
        if (isStuck) gsap.to(path, { attr: { d: edge(offsetX, offsetY) }, duration: 0.1 });
    });
    area.addEventListener('mouseleave', () => {
        isStuck = false;
        gsap.to(path, { attr: { d: edge() }, ease: 'elastic.out(1, 0.125)', duration: 2 });
    });
}
