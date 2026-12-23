// An endless list that scrolls, dragged with Blossom Carousel. Motion bends and shrinks its slides
// with the speed, and moves it a bit while the page scrolls.
import { Blossom } from '@blossom-carousel/core';
import { animate, cancelFrame, frame, mix, motionValue, scroll, wrap } from 'motion';
import { clamp } from '@/lib/utils';
import { maskPath } from '@/scripts/mask';
import { expoOut, slowTrailing, trail } from '@/scripts/timing';

const FLAT = 'M 1 0 C 1 0.25 1 0.75 1 1 L 0 1 C 0 0.75 0 0.25 0 0 Z';
const bentLeft = mix(
    FLAT,
    'M 1 0 C 0.85 0.25 0.85 0.75 1 1 L 0.15 1 C -0.05 0.75 -0.05 0.25 0.15 0 Z'
);
const bentRight = mix(
    FLAT,
    'M 0.85 0 C 1.05 0.25 1.05 0.75 0.85 1 L 0 1 C 0.15 0.75 0.15 0.25 0 0 Z'
);
/** The speed that bends the slides all the way, in pixels per frame. */
const MAX_SPEED = 40;
/** The same for a glide, which starts at its highest speed. */
const MAX_GLIDE_SPEED = 100;
/** How much smaller they are at that speed. */
const SHRINK = 0.24;

class MotionSwiper extends HTMLElement {
    #abort = new AbortController();
    #list!: HTMLElement;
    /** What is left of the pixels to move, `scrollLeft` can drop a part of one. */
    #rest = 0;
    /** What the buttons and the focus have moved the list by. */
    #glided = motionValue(0);

    connectedCallback() {
        this.#abort = new AbortController();
        this.#list = this.querySelector('ul')!;

        this.#startCarousel();

        // the first slide starts in the middle, now its center does
        this.#list.scrollTo({ left: this.#slideWidth / 2, behavior: 'instant' });
        this.#bendWithSpeed();
        this.#glideToSlides();
        this.#moveWithPage();
        void this.#reveal();
    }

    disconnectedCallback() {
        this.#abort.abort();
    }

    get #slides() {
        return [...this.#list.children] as HTMLElement[];
    }

    get #slideWidth() {
        return this.#list.firstElementChild!.clientWidth;
    }

    /** The width of all slides: scrolled by it, the list looks the same. */
    get #round() {
        return this.#slideWidth * this.#list.childElementCount;
    }

    #startCarousel() {
        const carousel = Blossom(this.#list, { repeat: true });
        carousel.init();

        // Its padding leaves the list no content width, so Blossom never sees it resize. This event
        // makes it measure. The slides it moved behind the end would count as well, so they go back.
        const resize = new ResizeObserver(() => {
            for (const slide of this.#slides) slide.style.translate = '';
            this.#list.dispatchEvent(new Event('slotchange'));
        });
        resize.observe(this);

        // Blossom places the slides before it starts over, so it has to place them again right after.
        let last = this.#list.scrollLeft;
        const placeAgain = () => {
            const isOver = Math.abs(this.#list.scrollLeft - last) > this.#round / 2;
            last = this.#list.scrollLeft;
            if (isOver) this.#place();
        };
        this.#list.addEventListener('scroll', placeAgain, { signal: this.#abort.signal });

        this.#abort.signal.addEventListener('abort', () => {
            resize.disconnect();
            carousel.destroy();
        });
    }

    /** Lets Blossom place the slides for this frame, the event of the browser comes in the next. */
    #place() {
        this.#list.dispatchEvent(new Event('scroll'));
    }

    #move(distance: number) {
        this.#rest += distance;
        const pixels = Math.trunc(this.#rest);
        if (pixels === 0) return;
        this.#rest -= pixels;
        const left = wrap(0, this.#round, this.#list.scrollLeft + pixels);
        this.#list.scrollTo({ left, behavior: 'instant' });
        this.#place();
    }

    #bendWithSpeed() {
        const mask = maskPath('swiper-mask', FLAT);
        for (const link of this.querySelectorAll('a')) link.style.clipPath = 'url(#swiper-mask)';

        const bend = trail();
        bend.on('change', amount => {
            mask.setAttribute('d', amount > 0 ? bentLeft(amount) : bentRight(-amount));
            this.#list.style.setProperty('--slide-scale', `${1 - Math.abs(amount) * SHRINK}`);
        });

        let last = this.#list.scrollLeft;
        const measure = () => {
            const { scrollLeft } = this.#list;
            const half = this.#round / 2;
            // it starts over after the last slide, which is no movement
            const speed = wrap(-half, half, scrollLeft - last);
            last = scrollLeft;
            const max = this.#glided.isAnimating() ? MAX_GLIDE_SPEED : MAX_SPEED;
            bend.set(clamp(speed / max, -1, 1));
        };
        frame.update(measure, true);
        this.#abort.signal.addEventListener('abort', () => cancelFrame(measure));
    }

    /** By one slide with the buttons, and to the middle with a link that gets the focus. */
    #glideToSlides() {
        const { signal } = this.#abort;
        const glided = this.#glided;
        let goal = glided.get();
        const unsubscribe = glided.on('change', value => this.#move(value - glided.getPrevious()!));
        signal.addEventListener('abort', () => {
            glided.stop();
            unsubscribe();
        });
        const glide = (distance: number) => {
            goal += distance;
            animate(glided, goal, { duration: 0.8, ease: expoOut });
        };

        const stop = () => {
            glided.stop();
            goal = glided.get();
        };
        this.#list.addEventListener('pointerdown', stop, { signal });
        this.#list.addEventListener('wheel', stop, { signal, passive: true });

        for (const button of this.querySelectorAll<HTMLElement>('[data-step]')) {
            // the focus stays where it is, the buttons are hidden from assistive technology
            button.addEventListener('mousedown', event => event.preventDefault(), { signal });
            button.addEventListener(
                'click',
                () => glide(Number(button.dataset.step) * this.#slideWidth),
                { signal }
            );
        }
        this.#list.addEventListener(
            'focusin',
            event => {
                const link = event.target as HTMLElement;
                if (!link.matches(':focus-visible')) return;
                const { left, width } = link.getBoundingClientRect();
                stop();
                glide(left + width / 2 - this.clientWidth / 2);
            },
            { signal }
        );
    }

    /** One slide further while it scrolls through the page. */
    #moveWithPage() {
        const progress = trail(slowTrailing);
        progress.on('change', value => {
            const distance = (value - progress.getPrevious()!) * this.#slideWidth;
            // it would take the list out of the hand
            if (!this.#list.matches(':active')) this.#move(distance);
        });
        const stop = scroll((amount: number) => progress.set(amount), {
            target: this,
            offset: ['start end', 'end start'],
        });
        this.#abort.signal.addEventListener('abort', stop);
    }

    /** Fades in once every image is there. */
    async #reveal() {
        const images = [...this.querySelectorAll('img')];
        await Promise.all([
            new Promise(resolve => setTimeout(resolve, 400)),
            // one that fails to load doesn't hold back the others
            ...images.map(image => image.decode().catch(() => {})),
        ]);
        this.parentElement!.removeAttribute('data-loading');
    }
}

customElements.define('motion-swiper', MotionSwiper);
