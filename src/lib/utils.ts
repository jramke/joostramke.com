export function lerp(from: number, to: number, amount: number) {
    return from * (1 - amount) + to * amount;
}

export function clamp(value: number, min: number, max: number) {
    return Math.min(Math.max(value, min), max);
}

/** How fast something moves, as a percentage of `max` in either direction. */
export function speed(delta: number, max: number) {
    return (100 / max) * clamp(delta, -max, max);
}

export function getAge() {
    return Math.floor((Date.now() - new Date('2001-08-02').getTime()) / 3.15576e10);
}
