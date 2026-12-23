// Photos on a plane larger than the screen, which moves against the pointer. Each is a trigger of one
// Dialog, and Motion moves the photo itself into it.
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
    /** Of the photo in the lightbox, the ones in the grid share another. */
    #openMask!: SVGPathElement;

    connectedCallback() {
        this.#abort = new AbortController();
        const { signal } = this.#abort;

        this.#openMask = maskPath('photo-mask-open', bentRect(BASE, STRAIGHT));

        let trigger: HTMLElement | null = null;
        this.#lightbox = mount('dialog', 'lightbox', ({ props, part }) =>
            new Lightbox({
                ...props,
                id: props.id,
                initialFocusEl: () => part('content'),
                onTriggerValueChange: ({ triggerElement }) => (trigger = triggerElement),
                onOpenChange: ({ open }) => {
                    if (!open) void this.#hide();
                    // the machine sets the trigger right after this call
                    else queueMicrotask(() => trigger && this.#show(trigger));
                },
            }).init()
        )!;
        this.#lightbox
            .part('content')!
            .addEventListener('click', () => this.#lightbox.api.setOpen(false), { signal });

        const items = this.#lightbox.parts('trigger');
        for (const image of this.querySelectorAll('img')) {
            image.style.clipPath = 'url(#photo-mask)';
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
        // `mount()` of html-primitives 0.0.2 would return this instance again on the next visit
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
        // opened again on its way back, it turns around
        const isReturning = this.#open?.item === item;
        if (!isReturning) {
            this.#land();
            this.#open = this.#lift(item);
        }
        const { photo, bend, scale } = this.#open!;
        this.#open!.isClosing = false;

        bendInFlight(this.#openMask, { rest: BASE, base: BASE_MOVING, bend, turn: 0.11 });
        const from = isReturning ? { x: null, y: null } : this.#wayBack();
        animate(
            photo,
            { x: [from.x, 0], y: [from.y, 0], scale: [isReturning ? null : scale, 1] },
            flight
        );
    }

    async #hide() {
        const open = this.#open;
        if (!open) return;
        open.isClosing = true;

        const bend = {
            left: back(open.bend.left),
            bottom: back(open.bend.bottom),
            right: back(open.bend.right),
            top: back(open.bend.top),
        };
        bendInFlight(this.#openMask, { rest: BASE, base: BASE_MOVING, bend, turn: 0.21 });
        await animate(open.photo, { ...this.#wayBack(), scale: open.scale }, flight);
        if (this.#open === open && open.isClosing) this.#land();
    }

    /** Moves the photo from the grid into the lightbox. */
    #lift(item: HTMLElement): OpenPhoto {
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

        image.style.clipPath = 'url(#photo-mask-open)';
        const bend = bendBetween(from, to);
        return { item, photo, image, bend, scale: from.width / width, isClosing: false };
    }

    /** Puts the photo back into the grid. */
    #land() {
        if (!this.#open) return;
        const { item, photo, image } = this.#open;
        this.#open = null;

        photo.parentElement!.hidden = true;
        item.append(photo);
        item.style.height = '';
        // now for this frame, and for Motion, which would write its last values again
        photo.style.transform = '';
        animate(photo, { x: 0, y: 0, scale: 1 }, { duration: 0 });
        image.style.clipPath = 'url(#photo-mask)';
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
