// An image that follows the pointer over the link it is in, bent and tilted by the movement.
import { gsap } from 'gsap';
import { lerp, speed } from '@/lib/utils';
import { bentRect, maskPath } from './mask';

const MAX_VELOCITY = 25;
const LERP = 0.1;
const BASE = 0.08;
const TILT = 0.0005;

class HoverImage extends HTMLElement {
    #abort = new AbortController();
    #link = this.parentElement!;
    #mask!: SVGPathElement;
    #isVisible = false;
    #pointer = { x: 0, y: 0 };
    #last = { x: 0, y: 0 };
    #velocity = { x: 0, y: 0 };

    connectedCallback() {
        this.#abort = new AbortController();
        this.#link = this.parentElement!;
        this.#mask = maskPath('hover-mask', bentRect(0, { left: 0, bottom: 0, right: 0, top: 0 }));
        this.style.clipPath = 'url(#hover-mask)';

        // without hover the image never shows, so it doesn't fly to the project either
        const canHover = matchMedia('(hover: hover)').matches;
        this.classList.toggle('flip-none', !canHover);
        if (!canHover) return;

        const { signal } = this.#abort;
        addEventListener('mousemove', event => this.#follow(event), { signal });
        addEventListener('scroll', () => this.#follow(), { signal, passive: true });
        this.#link.addEventListener('mouseenter', () => this.#toggle(true), { signal });
        this.#link.addEventListener('mouseleave', () => this.#toggle(false), { signal });
        this.#render();
    }

    disconnectedCallback() {
        this.#abort.abort();
        gsap.killTweensOf(this);
    }

    #toggle(isVisible: boolean) {
        this.#isVisible = isVisible;
        gsap.to(this, { opacity: isVisible ? 1 : 0, duration: 0.15 });
    }

    #follow(pointer?: MouseEvent) {
        if (pointer) this.#pointer = { x: pointer.clientX, y: pointer.clientY };
        const { left, top } = this.#link.getBoundingClientRect();
        gsap.to(this, {
            x: this.#pointer.x - left - this.clientWidth / 2,
            y: this.#pointer.y - top - this.clientHeight / 2,
        });
    }

    #render() {
        if (this.#abort.signal.aborted) return;
        requestAnimationFrame(() => this.#render());

        const { x, y } = this.#pointer;
        const speedX = speed(x - this.#last.x, MAX_VELOCITY);
        this.#velocity = {
            x: lerp(this.#velocity.x, speedX, LERP),
            y: lerp(this.#velocity.y, speed(y - this.#last.y, MAX_VELOCITY), LERP),
        };
        this.#last = { x, y };
        // the mask is shared: only the image in view writes it
        if (!this.#isVisible) return;

        const { x: horizontal, y: vertical } = this.#velocity;
        const base = (BASE / 100) * 1.2 * Math.max(Math.abs(horizontal), Math.abs(vertical));
        const bend = { left: horizontal, right: horizontal, bottom: vertical, top: vertical };
        gsap.to(this.#mask, { attr: { d: bentRect(base, bend) } });
        gsap.to(this, { rotate: (speedX * TILT * 180) / Math.PI });
    }
}

customElements.define('hover-image', HoverImage);
