export function clamp(value: number, min: number, max: number) {
    return Math.min(Math.max(value, min), max);
}

/** How fast something moves, as a percentage of `max` in either direction. */
export function speed(delta: number, max: number) {
    return (100 / max) * clamp(delta, -max, max);
}
