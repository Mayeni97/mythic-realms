// When the engine throws, the saved fuzz failure must still end with the move
// that caused it. The engine never throws with the real cards, so this file
// swaps in an applyAction and playCpuAction that throw on demand. That swap
// covers the whole file, which is why these tests live apart from fuzz.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type * as Engine from '../src/engine'
import { setupFromSeed } from '../src/sim/fuzzSetup'
import { THREW, runFuzzMatch } from '../src/sim/runMatch'

/** Throw on this many-th call of the swapped function (1 = the first). 0 means never throw. */
const crash = vi.hoisted(() => ({ applyActionOn: 0, playCpuActionOn: 0, calls: { apply: 0, cpu: 0 } }))

vi.mock('../src/engine', async (importOriginal) => {
  const real = await importOriginal<typeof Engine>()
  return {
    ...real,
    applyAction: (...args: Parameters<typeof real.applyAction>) => {
      crash.calls.apply += 1
      if (crash.calls.apply === crash.applyActionOn) throw new Error('boom in applyAction')
      return real.applyAction(...args)
    },
    playCpuAction: (...args: Parameters<typeof real.playCpuAction>) => {
      crash.calls.cpu += 1
      if (crash.calls.cpu === crash.playCpuActionOn) throw new Error('boom in playCpuAction')
      return real.playCpuAction(...args)
    },
  }
})

/** Stop throwing and restart the call counts. */
function reset(): void {
  crash.applyActionOn = 0
  crash.playCpuActionOn = 0
  crash.calls = { apply: 0, cpu: 0 }
}

afterEach(reset)

/** The first seed whose setup has these controllers and no illegal moves (illegal moves call applyAction too). */
function seedWith(controllers: string): number {
  for (let seed = 1; ; seed++) {
    const setup = setupFromSeed(seed)
    if (setup.controllers.join(' vs ') === controllers && !setup.illegalMoves) return seed
  }
}

describe('crash log', () => {
  it("ends with the random player's move that made applyAction throw", () => {
    crash.applyActionOn = 5
    const result = runFuzzMatch(setupFromSeed(seedWith('random vs random')))
    expect(result.failure?.problems[0]).toBe(`${THREW}: boom in applyAction`)
    expect(result.log).toHaveLength(5)
    expect(result.log.filter((e) => e.threw)).toEqual([result.log[4]])
    expect(result.log[4].effects).toEqual([])
  })

  it("ends with the CPU's move that made playCpuAction throw", () => {
    crash.playCpuActionOn = 3
    const result = runFuzzMatch(setupFromSeed(seedWith('cpu vs cpu')))
    expect(result.failure?.problems[0]).toBe(`${THREW}: boom in playCpuAction`)
    expect(result.log).toHaveLength(3)
    const last = result.log[2]
    expect(last.threw).toBe(true)
    expect(last.action.type).toBeTruthy()
  })

  it('logs the crashing move only once, and nothing extra when no move crashes', () => {
    crash.applyActionOn = 1
    const crashed = runFuzzMatch(setupFromSeed(seedWith('random vs random')))
    expect(crashed.log).toHaveLength(1)
    expect(crashed.log[0].threw).toBe(true)

    reset()
    const clean = runFuzzMatch(setupFromSeed(seedWith('random vs random')))
    expect(clean.failure).toBeNull()
    expect(clean.log.some((e) => e.threw)).toBe(false)
  })
})

