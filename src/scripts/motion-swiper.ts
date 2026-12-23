// An endless slider whose slides bend and shrink with its speed. It moves a bit while the page
// scrolls.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { clamp, lerp } from '@/lib/utils';
import { maskPath } from './mask';

gsap.registerPlugin(ScrollTrigger);

const LERP = 0.12;
const DRAG_SPEED = 2.5;
const FLAT = 'M 1 0 C 1 0.25 1 0.75 1 1 L 0 1 C 0 0.75 0 0.25 0 0 Z';
const BENT_LEFT = 'M 1 0 C 0.85 0.25 0.85 0.75 1 1 L 0.15 1 C -0.05 0.75 -0.05 0.25 0.15 0 Z';
const BENT_RIGHT = 'M 0.85 0 C 1.05 0.25 1.05 0.75 0.85 1 L 0 1 C 0.15 0.75 0.15 0.25 0 0 Z';

const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

class MotionSwiper extends HTMLElement {
    #abort = new AbortController();
    #slides: HTMLElement[] = [];
    #mask!: SVGPathElement;
    #bends!: Record<'left' | 'right', gsap.core.Tween>;
    #teaser?: ScrollTrigger;

    #width = 0;
    #slideWidth = 0;
    /** Where the slides are, on their way to `#target`. */
    #position = 0;
    #target = 0;
    #direction: 'left' | 'right' = 'left';
    #isStraightening = false;
    #pressedAt: number | null = null;

    connectedCallback() {
        this.#abort = new AbortController();
        this.#slides = [...this.querySelectorAll<HTMLElement>('[data-slide]')];
        this.#mask = maskPath('swiper-mask', FLAT);
        this.#bends = {
            left: gsap.to(this.#mask, { paused: true, attr: { d: BENT_LEFT } }),
            right: gsap.to(this.#mask, { paused: true, attr: { d: BENT_RIGHT } }),
        };
        for (const link of this.querySelectorAll('a')) link.style.clipPath = 'url(#swiper-mask)';
        this.#measure();
        this.#listen();
        this.#render();
        this.#tease();
        void this.#reveal();
    }

    disconnectedCallback() {
        this.#abort.abort();
        this.#teaser?.kill();
        this.#bends.left.kill();
        this.#bends.right.kill();
    }

    #measure() {
        this.#width = this.clientWidth;
        this.#slideWidth = this.#slides[0].clientWidth;
    }

    #listen() {
        const { signal } = this.#abort;
        const release = () => {
            this.#pressedAt = null;
            this.removeAttribute('data-dragging');
        };
        this.addEventListener('pointerdown', ({ clientX }) => (this.#pressedAt = clientX), {
            signal,
        });
        this.addEventListener(
            'pointermove',
            ({ clientX }) => {
                if (this.#pressedAt === null) return;
                this.setAttribute('data-dragging', '');
                this.#target += (clientX - this.#pressedAt) * DRAG_SPEED;
                this.#pressedAt = clientX;
            },
            { signal }
        );
        addEventListener('pointerup', release, { signal });
        addEventListener('pointercancel', release, { signal });
        addEventListener('resize', () => this.#measure(), { signal });

        this.#slides.forEach((slide, index) => {
            slide.querySelector('a')!.addEventListener(
                'focus',
                () => {
                    if (this.#pressedAt === null) this.#center(index);
                },
                { signal }
            );
        });
        const step = (selector: string, direction: number) =>
            this.querySelector(selector)!.addEventListener(
                'click',
                () => (this.#target += direction * this.#slideWidth),
                { signal }
            );
        step('[data-prev]', 1);
        step('[data-next]', -1);
    }

    #center(index: number) {
        const x = Number(gsap.getProperty(this.#slides[index], 'x'));
        this.#target -= x - (this.#width - this.#slideWidth) / 2;
    }

    #render() {
        if (this.#abort.signal.aborted) return;
        requestAnimationFrame(() => this.#render());

        const last = this.#position;
        this.#position = lerp(last, this.#target, LERP);
        this.#place();

        let speed = round(clamp(this.#position - last, -100, 100));
        if (speed !== 0) this.#direction = speed > 0 ? 'right' : 'left';
        let progress = round(Math.abs(speed) / 100);
        if (this.#isStraightening) {
            progress = lerp(progress, 0, LERP);
            speed = lerp(speed, 0, LERP);
        }

        gsap.to(this.#bends[this.#direction], { progress });
        if (!this.hasAttribute('data-dragging')) this.#straighten();
        gsap.to(this.#slides, { scale: 1 - Math.abs(speed) * LERP * 0.02 });
    }

    #place() {
        const total = this.#slides.length * this.#slideWidth;
        const wrap = gsap.utils.wrap(-this.#slideWidth, total - this.#slideWidth);
        const start = this.#position + (this.#width - this.#slideWidth) / 2;
        gsap.set(this.#slides, {
            x: index => wrap(Math.trunc(index * this.#slideWidth + start)),
        });
    }

    #straighten() {
        this.#isStraightening = true;
        gsap.to(this.#bends[this.#direction], { progress: 0 });
        gsap.to(this.#mask, {
            duration: 0.5,
            attr: { d: FLAT },
            onComplete: () => (this.#isStraightening = false),
        });
    }

    /** One slide further while the slider scrolls through the page. */
    #tease() {
        const scrolled = { x: 0 };
        let last = 0;
        this.#teaser = ScrollTrigger.create({
            trigger: this,
            scrub: 1,
            animation: gsap.to(scrolled, {
                x: this.#slideWidth,
                ease: 'none',
                onUpdate: () => {
                    this.#target -= scrolled.x - last;
                    last = scrolled.x;
                },
            }),
        });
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
