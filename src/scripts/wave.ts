// An emoji that waves once, then leans towards the pointer.
import { gsap } from 'gsap';

class WaveEmoji extends HTMLElement {
    #abort = new AbortController();

    connectedCallback() {
        this.#abort = new AbortController();
        const emoji = this.firstElementChild;
        gsap.set(emoji, { transformOrigin: '55% 90%' });
        gsap.timeline({
            defaults: { duration: 0.2, ease: 'power1.out' },
            onComplete: () =>
                addEventListener(
                    'mousemove',
                    ({ clientX }) => {
                        const fromCenter = (clientX - innerWidth / 2) / innerWidth;
                        gsap.to(emoji, { rotate: (fromCenter * 180) / Math.PI });
                    },
                    { signal: this.#abort.signal }
                ),
        })
            .to(emoji, { rotate: -25, duration: 0.15 })
            .to(emoji, { rotate: 20 })
            .to(emoji, { rotate: -15 })
            .to(emoji, { rotate: 15 })
            .to(emoji, { rotate: 0 });
    }

    disconnectedCallback() {
        this.#abort.abort();
    }
}

customElements.define('wave-emoji', WaveEmoji);
