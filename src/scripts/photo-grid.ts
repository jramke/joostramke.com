// Photos on a plane larger than the screen, which moves against the pointer. A click on one opens it
// in a Dialog, where Motion moves the photo itself.
import { mount } from 'html-primitives';
import { Dialog } from 'html-primitives/dialog';
import { animate, cancelFrame, frame, stagger, styleEffect, transformValue } from 'motion';
import { speed } from '@/lib/utils';
import { bendBetween, bendInFlight, bentRect, maskPath, STRAIGHT, type Bend } from './mask';
import { flight, quadOut, trail } from './timing';

const MAX_VELOCITY = 20;
const BASE = 0.05;
const BASE_MOVING = 0.08;
/** Degrees at full speed. */
const TILT = 2.86;
/** How far a photo moves on its own at most, in pixels. */
const DRIFT = 150;

// The photo flies back after the dialog closed, so `hidden` is set here.
const Lightbox = Dialog.withParts({
    content: props => ({ ...props, hidden: undefined }),
});

interface OpenPhoto {
    item: HTMLElement;
    photo: HTMLElement;
    image: HTMLImageElement;
    bend: Bend;
    /** The size of the photo in the grid, relative to its size in the lightbox. */
    scale: number;
    isClosing: boolean;
}

const back = (side: number) => -side * 0.5;

class PhotoGrid extends HTMLElement {
    #abort = new AbortController();
    #lightbox!: InstanceType<typeof Lightbox>;
    #open: OpenPhoto | null = null;

    connectedCallback() {
        this.#abort = new AbortController();
        const { signal } = this.#abort;

        this.#lightbox = mount('dialog', 'lightbox', ({ props, part }) =>
            new Lightbox({
                ...props,
                id: props.id,
                open: false,
                initialFocusEl: () => part('content'),
                finalFocusEl: () => this.#open?.item ?? null,
                onOpenChange: ({ open }) => {
                    if (!open) void this.#hide();
                },
            }).init()
        )!;
        this.#lightbox
            .part('content')!
            .addEventListener('click', () => void this.#hide(), { signal });

        const items = [...this.querySelectorAll<HTMLElement>('[data-photo-item]')];
        for (const item of items) {
            item.querySelector('img')!.style.clipPath = 'url(#photo-mask)';
            item.addEventListener('click', () => this.#show(item), { signal });
        }
        this.#followPointer(items);

        this.classList.remove('opacity-0');
        animate(
            items,
            { opacity: [0, 1], scale: [0, 1] },
            { duration: 0.5, ease: quadOut, delay: stagger(0.04, { startDelay: 0.2 }) }
        );
    }

    disconnectedCallback() {
        this.#abort.abort();
        // `mount()` of html-primitives 0.0.2 returns a mounted instance, on the next visit that would
        // be the one of this visit
        this.#lightbox.destroy();
    }

    #followPointer(items: HTMLElement[]) {
        const { signal } = this.#abort;
        const area = this.parentElement!;
        const mask = maskPath('photo-mask', bentRect(BASE, STRAIGHT));

        const plane = { stiffness: 36, damping: 12 };
        const [planeX, planeY] = [trail(plane), trail(plane)];
        const [driftX, driftY, rotate, bendX, bendY] = Array.from({ length: 5 }, () => trail());
        let target = { x: 0, y: 0 };
        let last = target;

        area.addEventListener(
            'mousemove',
            ({ clientX, clientY }) => {
                if (this.#open) return;
                const { offsetWidth: width, offsetHeight: height } = area;
                const x = (clientX - width / 2) / width;
                const y = (clientY - height / 2) / height;
                target = {
                    x: -x * (this.offsetWidth - width),
                    y: -y * (this.offsetHeight - height),
                };
                planeX.set(target.x);
                planeY.set(target.y);
                driftX.set(x);
                driftY.set(y);
            },
            { signal }
        );

        const bend = () => {
            const speedX = speed(target.x - last.x, MAX_VELOCITY);
            bendX.set(speedX);
            bendY.set(speed(target.y - last.y, MAX_VELOCITY));
            rotate.set((speedX / 100) * TILT);
            last = target;

            const [horizontal, vertical] = [bendX.get(), bendY.get()];
            const sides = { left: horizontal, right: horizontal, bottom: vertical, top: vertical };
            mask.setAttribute('d', bentRect(BASE, sides));
        };

        const unbind = [
            styleEffect(this, { x: planeX, y: planeY }),
            ...items.map(item => {
                const [strengthX, strengthY] = [Math.random() * DRIFT, Math.random() * DRIFT];
                return styleEffect(item, {
                    x: transformValue(() => driftX.get() * strengthX),
                    y: transformValue(() => driftY.get() * strengthY),
                    rotate,
                });
            }),
        ];
        frame.update(bend, true);
        signal.addEventListener('abort', () => {
            cancelFrame(bend);
            for (const stop of unbind) stop();
        });
    }

    #show(item: HTMLElement) {
        if (this.#open) return;
        const photo = item.querySelector<HTMLElement>('[data-photo]')!;
        const image = photo.querySelector('img')!;
        const lightbox = this.#lightbox.part('content')!;

        const from = photo.getBoundingClientRect();
        item.style.height = `${item.offsetHeight}px`;
        lightbox.hidden = false;
        lightbox.append(photo);
        const to = photo.getBoundingClientRect();
        // on a narrow screen the image does not fill its box
        const width = Math.min(to.width, (to.height * image.naturalWidth) / image.naturalHeight);

        const bend = bendBetween(from, to);
        const scale = from.width / width;
        this.#open = { item, photo, image, bend, scale, isClosing: false };
        this.#lightbox.updateProps({ open: true });

        const mask = maskPath('photo-mask-open', bentRect(BASE, STRAIGHT));
        image.style.clipPath = 'url(#photo-mask-open)';
        bendInFlight(mask, { rest: BASE, base: BASE_MOVING, bend, turn: 0.11 });
        const { x, y } = this.#wayBack();
        animate(photo, { x: [x, 0], y: [y, 0], scale: [scale, 1] }, flight);
    }

    async #hide() {
        if (!this.#open || this.#open.isClosing) return;
        this.#open.isClosing = true;
        const { item, photo, image, bend, scale } = this.#open;
        const lightbox = this.#lightbox.part('content')!;
        this.#lightbox.updateProps({ open: false });

        bendInFlight(document.querySelector('#photo-mask-open path')!, {
            rest: BASE,
            base: BASE_MOVING,
            bend: {
                left: back(bend.left),
                bottom: back(bend.bottom),
                right: back(bend.right),
                top: back(bend.top),
            },
            turn: 0.21,
        });
        await animate(photo, { ...this.#wayBack(), scale }, flight);

        item.append(photo);
        item.style.height = '';
        // now for this frame, and for Motion, which would write its last values again
        photo.style.transform = '';
        animate(photo, { x: 0, y: 0, scale: 1 }, { duration: 0 });
        image.style.clipPath = 'url(#photo-mask)';
        lightbox.hidden = true;
        this.#open = null;
    }

    /** From the middle of the lightbox to the middle of the place in the grid. */
    #wayBack() {
        const [to, from] = [this.#open!.item, this.#lightbox.part('content')!].map(element => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return { x: x + width / 2, y: y + height / 2 };
        });
        return { x: to.x - from.x, y: to.y - from.y };
    }
}

customElements.define('photo-grid', PhotoGrid);
