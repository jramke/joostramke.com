// An emoji that waves once, then leans towards the pointer.
import { animate } from 'motion';
import { quadOut, trailing } from './timing';

class WaveEmoji extends HTMLElement {
    #abort = new AbortController();

    async connectedCallback() {
        this.#abort = new AbortController();
        const { signal } = this.#abort;
        const emoji = this.firstElementChild!;
        const times = [0, 0.15, 0.35, 0.55, 0.75, 0.95];
        const duration = times.at(-1)!;

        await animate(
            emoji,
            { rotate: [0, -25, 20, -15, 15, 0] },
            { duration, times: times.map(time => time / duration), ease: quadOut }
        );
        addEventListener(
            'mousemove',
            ({ clientX }) => {
                const fromCenter = (clientX - innerWidth / 2) / innerWidth;
                animate(
                    emoji,
                    { rotate: (fromCenter * 180) / Math.PI },
                    { type: 'spring', ...trailing }
                );
            },
            { signal }
        );
    }

    disconnectedCallback() {
        this.#abort.abort();
    }
}

customElements.define('wave-emoji', WaveEmoji);
