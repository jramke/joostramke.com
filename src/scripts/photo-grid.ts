// Photos on a plane larger than the screen, which moves against the pointer. A click on one opens it
// in a Dialog, where GSAP moves the photo itself.
import { gsap } from 'gsap';
import { mount } from 'html-primitives';
import { Dialog } from 'html-primitives/dialog';
import { lerp, speed } from '@/lib/utils';
import { bendBetween, boundsOf, Flip, smoothIn } from './flip';
import { bentRect, maskPath, type Bend } from './mask';

const MAX_VELOCITY = 20;
const LERP = 0.1;
const BASE = 0.05;
const BASE_MOVING = 0.08;
const TILT = 0.0005;
const STRAIGHT: Bend = { left: 0, bottom: 0, right: 0, top: 0 };

// The photo flies back after the dialog closed, so `hidden` is set here.
const Lightbox = Dialog.withParts({
    content: props => ({ ...props, hidden: undefined }),
});

interface OpenPhoto {
    item: HTMLElement;
    photo: HTMLElement;
    mask: SVGPathElement;
    state: Flip.FlipState;
    bend: Bend;
}

const back = (side: number) => -side * 0.5;

class PhotoGrid extends HTMLElement {
    #abort = new AbortController();
    #items: HTMLElement[] = [];
    #offsets: { x: number; y: number }[] = [];
    #masks: SVGPathElement[] = [];
    #lightbox!: InstanceType<typeof Lightbox>;
    #open: OpenPhoto | null = null;
    #isAnimating = false;

    #plane = { x: 0, y: 0 };
    #last = { x: 0, y: 0 };
    #velocity = { x: 0, y: 0 };

    connectedCallback() {
        this.#abort = new AbortController();
        this.#items = [...this.querySelectorAll<HTMLElement>('[data-photo-item]')];
        this.#offsets = this.#items.map(() => ({
            x: gsap.utils.random(0, 150),
            y: gsap.utils.random(0, 150),
        }));
        this.#masks = this.#items.map((item, index) => {
            const id = `photo-mask-${index}`;
            item.querySelector('img')!.style.clipPath = `url(#${id})`;
            return maskPath(id, bentRect(BASE, STRAIGHT));
        });

        this.#lightbox = mount('dialog', 'lightbox', ({ props }) =>
            new Lightbox({
                ...props,
                id: props.id,
                open: false,
                initialFocusEl: () => this.#lightbox.part('content'),
                finalFocusEl: () => this.#open?.item ?? null,
                onOpenChange: ({ open }) => {
                    if (!open) this.#hide();
                },
            }).init()
        )!;

        const { signal } = this.#abort;
        this.#items.forEach((item, index) =>
            item.addEventListener('click', () => this.#show(item, this.#masks[index]), { signal })
        );
        this.#lightbox.part('content')!.addEventListener('click', () => this.#hide(), { signal });
        this.parentElement!.addEventListener('mousemove', event => this.#move(event), { signal });

        gsap.set(this, { xPercent: -50, yPercent: -50 });
        this.classList.remove('opacity-0');
        gsap.fromTo(
            this.#items,
            { opacity: 0, scale: 0 },
            { opacity: 1, scale: 1, stagger: 0.04, delay: 0.2 }
        );
        this.#render();
    }

    disconnectedCallback() {
        this.#abort.abort();
        // `mount()` returns a mounted instance, on the next visit that would be the one of this visit
        this.#lightbox.destroy();
    }

    #move({ clientX, clientY }: MouseEvent) {
        if (this.#open) return;
        const { offsetWidth: width, offsetHeight: height } = this.parentElement!;
        const x = (clientX - width / 2) / width;
        const y = (clientY - height / 2) / height;
        this.#plane = { x: -x * (this.offsetWidth - width), y: -y * (this.offsetHeight - height) };

        gsap.to(this, { ...this.#plane, xPercent: -50, yPercent: -50, duration: 1 });
        gsap.to(this.#items, {
            x: index => x * this.#offsets[index].x,
            y: index => y * this.#offsets[index].y,
        });
    }

    #render() {
        if (this.#abort.signal.aborted || this.#open) return;
        requestAnimationFrame(() => this.#render());

        const { x, y } = this.#plane;
        const speedX = speed(x - this.#last.x, MAX_VELOCITY);
        this.#velocity = {
            x: lerp(this.#velocity.x, speedX, LERP),
            y: lerp(this.#velocity.y, speed(y - this.#last.y, MAX_VELOCITY), LERP),
        };
        this.#last = { x, y };

        const { x: horizontal, y: vertical } = this.#velocity;
        const bend = { left: horizontal, right: horizontal, bottom: vertical, top: vertical };
        gsap.to(this.#masks, { attr: { d: bentRect(BASE, bend) } });
        gsap.to(this.#items, { rotate: (speedX * TILT * 180) / Math.PI });
    }

    #show(item: HTMLElement, mask: SVGPathElement) {
        if (this.#open) return;
        const photo = item.querySelector<HTMLElement>('[data-photo]')!;
        const lightbox = this.#lightbox.part('content')!;

        this.#isAnimating = true;
        this.#velocity = { x: 0, y: 0 };
        gsap.killTweensOf(this);
        gsap.killTweensOf(this.#items);
        gsap.set(item, { height: item.offsetHeight });

        const state = Flip.getState(photo);
        lightbox.hidden = false;
        lightbox.append(photo);
        const bend = bendBetween(boundsOf(state), photo.getBoundingClientRect());
        this.#open = { item, photo, mask, state, bend };
        this.#lightbox.updateProps({ open: true });

        this.#bendWhileMoving(mask, bend, 0.15);
        Flip.from(state, {
            ease: smoothIn,
            duration: 0.8,
            onComplete: () => {
                this.#isAnimating = false;
            },
        });
    }

    #hide() {
        if (!this.#open || this.#isAnimating) return;
        const { item, photo, mask, state, bend } = this.#open;
        this.#isAnimating = true;
        this.#lightbox.updateProps({ open: false });

        this.#bendWhileMoving(
            mask,
            {
                left: back(bend.left),
                bottom: back(bend.bottom),
                right: back(bend.right),
                top: back(bend.top),
            },
            0.25
        );
        Flip.to(state, {
            targets: photo,
            ease: smoothIn,
            duration: 0.8,
            onComplete: () => {
                item.append(photo);
                gsap.set(photo, { clearProps: 'all' });
                gsap.set(item, { clearProps: 'height' });
                this.#lightbox.part('content')!.hidden = true;
                this.#open = null;
                this.#isAnimating = false;
                this.#render();
            },
        });
    }

    #bendWhileMoving(mask: SVGPathElement, bend: Bend, until: number) {
        gsap.killTweensOf(mask);
        gsap.to(mask, { attr: { d: bentRect(BASE_MOVING, bend) }, delay: 0.04 });
        gsap.to(mask, { attr: { d: bentRect(BASE, STRAIGHT) }, delay: until });
    }
}

customElements.define('photo-grid', PhotoGrid);
