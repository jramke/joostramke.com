// The top edge of the footer sticks to the pointer that crosses it, and snaps back.
import { animate } from 'motion';
import { maskPath } from '@/lib/mask';
import { quadOut } from '@/lib/timing';

const EDGE = 100;
/** How far down the pointer holds the edge. */
const REACH = 200;

const root = document.querySelector<HTMLElement>('[data-elastic]')!;
const footer = root.firstElementChild as HTMLElement;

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
    animate(path, { d: edge() }, { duration: 0 });
}).observe(footer);

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const release = () => {
        if (!isStuck) return;
        isStuck = false;
        animate(path, { d: edge() }, { type: 'spring', stiffness: 640, damping: 7 });
    };
    // on the footer and not on a layer over it, which would keep the pointer from its text
    root.addEventListener('mousemove', ({ clientX, clientY }) => {
        const { left, top } = root.getBoundingClientRect();
        const x = clientX - left;
        const y = clientY - top;
        if (y > REACH) return release();
        const side = Math.sign(y - EDGE);
        if (lastSide && lastSide !== side) isStuck = true;
        lastSide = side;
        if (isStuck) animate(path, { d: edge(x, y) }, { duration: 0.1, ease: quadOut });
    });
    root.addEventListener('mouseleave', release);
}
