// An image that follows the pointer over the link it is in, bent and tilted by the movement.
import { animate, cancelFrame, frame, styleEffect } from 'motion';
import { speed } from '@/lib/utils';
import { bentRect, maskPath, STRAIGHT } from './mask';
import { trail } from './timing';

const MAX_VELOCITY = 25;
const BASE = 0.00096;
/** Degrees at full speed. */
const TILT = 2.86;

class HoverImage extends HTMLElement {
    #abort = new AbortController();

    connectedCallback() {
        this.#abort = new AbortController();
        const { signal } = this.#abort;
        const link = this.parentElement!;
        const mask = maskPath('hover-mask', bentRect(0, STRAIGHT));
        this.style.clipPath = 'url(#hover-mask)';

        // without hover the image never shows, so it doesn't fly to the project either
        const canHover = matchMedia('(hover: hover)').matches;
        this.classList.toggle('flip-none', !canHover);
        if (!canHover) return;

        const x = trail();
        const y = trail();
        const rotate = trail();
        const bendX = trail();
        const bendY = trail();
        let pointer = { x: 0, y: 0 };
        let last = pointer;
        let isVisible = false;

        const follow = () => {
            const { left, top } = link.getBoundingClientRect();
            x.set(pointer.x - left - this.clientWidth / 2);
            y.set(pointer.y - top - this.clientHeight / 2);
        };
        const toggle = (visible: boolean) => {
            isVisible = visible;
            animate(this, { opacity: visible ? 1 : 0 }, { duration: 0.15 });
        };
        const bend = () => {
            const speedX = speed(pointer.x - last.x, MAX_VELOCITY);
            bendX.set(speedX);
            bendY.set(speed(pointer.y - last.y, MAX_VELOCITY));
            rotate.set((speedX / 100) * TILT);
            last = pointer;
            // the mask is shared: only the image in view writes it
            if (!isVisible) return;

            const [horizontal, vertical] = [bendX.get(), bendY.get()];
            const base = BASE * Math.max(Math.abs(horizontal), Math.abs(vertical));
            const sides = { left: horizontal, right: horizontal, bottom: vertical, top: vertical };
            mask.setAttribute('d', bentRect(base, sides));
        };

        addEventListener(
            'mousemove',
            event => {
                pointer = { x: event.clientX, y: event.clientY };
                follow();
            },
            { signal }
        );
        addEventListener('scroll', follow, { signal, passive: true });
        link.addEventListener('mouseenter', () => toggle(true), { signal });
        link.addEventListener('mouseleave', () => toggle(false), { signal });

        const unbind = styleEffect(this, { x, y, rotate });
        frame.update(bend, true);
        signal.addEventListener('abort', () => {
            cancelFrame(bend);
            unbind();
        });
    }

    disconnectedCallback() {
        this.#abort.abort();
    }
}

customElements.define('hover-image', HoverImage);
