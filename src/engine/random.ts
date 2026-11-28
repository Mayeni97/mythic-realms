// Seeded random numbers. The same seed always produces the same sequence,
// which makes matches reproducible and testable.
//
// The generator is "mulberry32": tiny, fast, and good enough for games.
// Its whole state is one 32-bit number, so it can live inside MatchState.

/** Returns a random number in [0, 1) and the generator's next state. */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296
  return { value, state: next }
}

/** Returns a random whole number from 0 up to (but not including) max. */
export function nextInt(state: number, max: number): { value: number; state: number } {
  const r = nextRandom(state)
  return { value: Math.floor(r.value * max), state: r.state }
}

/**
 * Fisher-Yates shuffle. Returns a new shuffled array (the input is untouched)
 * and the generator state to use next.
 */
export function shuffle<T>(items: readonly T[], state: number): { result: T[]; state: number } {
  const result = [...items]
  let rng = state
  for (let i = result.length - 1; i > 0; i--) {
    const pick = nextInt(rng, i + 1)
    rng = pick.state
    ;[result[i], result[pick.value]] = [result[pick.value], result[i]]
  }
  return { result, state: rng }
}
