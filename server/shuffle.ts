/** Returns a seedable random number generator (mulberry32) for numbers from 0 up to, but not including, 1. */
function random(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Returns a shuffled copy. The same seed always gives the same order, so an attempt can store only the seed. */
export function shuffleSeeded<T>(items: readonly T[], seed: number): T[] {
    const result = [...items];
    const next = random(seed);
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}
