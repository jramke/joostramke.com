// Draws the images with pixi.js. gsap ripples them with a displacement filter: a second image says for
// each pixel how far it moves.
import { gsap } from 'gsap';

/** How long the ripples grow, and calm down again, in seconds. */
export const DURATION = 1;

export async function createWater(
    canvas: HTMLCanvasElement,
    slideUrls: string[],
    displacementUrl: string
) {
    // large, and only this page needs it
    const PIXI = await import('pixi.js');
    const [displacement, ...textures] = await Promise.all(
        [displacementUrl, ...slideUrls].map(url => PIXI.Texture.fromURL(url))
    );

    const app = new PIXI.Application({
        view: canvas,
        resizeTo: canvas.parentElement!,
        resolution: devicePixelRatio,
        autoDensity: true,
        backgroundAlpha: 0,
        // it only draws when something changes
        autoStart: false,
    });
    const slides = textures.map(texture => app.stage.addChild(new PIXI.Sprite(texture)));

    displacement.baseTexture.wrapMode = PIXI.WRAP_MODES.REPEAT;
    const ripples = new PIXI.Sprite(displacement);
    const filter = new PIXI.DisplacementFilter(ripples, 0);
    filter.resolution = devicePixelRatio;
    app.stage.filters = [filter];
    app.stage.filterArea = app.screen;

    /** Like `object-fit: cover`. */
    const cover = () => {
        const { width, height } = app.screen;
        for (const slide of slides) {
            slide.scale.set(Math.max(width / slide.texture.width, height / slide.texture.height));
            slide.position.set((width - slide.width) / 2, (height - slide.height) / 2);
        }
        app.render();
    };
    app.renderer.on('resize', cover);

    const show = (index: number) => {
        for (const [i, slide] of slides.entries()) slide.visible = i === index;
    };
    let timeline: gsap.core.Timeline | undefined;

    return {
        show(index: number) {
            show(index);
            cover();
        },
        /** The image changes while the ripples are the strongest. */
        flood(index: number) {
            timeline?.kill();
            timeline = gsap
                .timeline({ defaults: { duration: DURATION }, onUpdate: () => app.render() })
                .to(ripples.anchor, { x: -0.2, y: -0.2, ease: 'none' }, 0)
                .to(filter.scale, { x: 150, y: 150, ease: 'power2.in' }, 0)
                .call(show, [index], DURATION)
                .to(ripples.anchor, { x: 0, y: 0, ease: 'power2.out' }, DURATION)
                .to(filter.scale, { x: 0, y: 0, ease: 'power2.out' }, DURATION);
        },
        destroy() {
            timeline?.kill();
            app.destroy(false, { children: true, texture: true, baseTexture: true });
            ripples.destroy({ texture: true, baseTexture: true });
        },
    };
}
