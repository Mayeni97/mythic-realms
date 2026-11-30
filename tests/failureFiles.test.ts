import { describe, expect, it } from 'vitest'
import { FUZZ_PREFIX, SIMULATE_PREFIX, ownFailureFiles } from '../src/sim/failureFiles'

// A reports/failures/ folder after both tools have run.
const FOLDER = [
  'seed-12.json',
  'seed-4031.json',
  'fuzz-seed-9643.json',
  'fuzz-seed-9643-shrunk.json',
  'fuzz-seed-12.json',
  'notes.txt',
]

describe('failure files', () => {
  it('lets the simulator clear only its own seed-*.json files, keeping fuzz files', () => {
    expect(ownFailureFiles(FOLDER, SIMULATE_PREFIX)).toEqual(['seed-12.json', 'seed-4031.json'])
  })

  it('lets the fuzz tester clear only its own fuzz-*.json files, keeping simulator files', () => {
    expect(ownFailureFiles(FOLDER, FUZZ_PREFIX)).toEqual([
      'fuzz-seed-9643.json',
      'fuzz-seed-9643-shrunk.json',
      'fuzz-seed-12.json',
    ])
  })

  it('never gives both tools the same file', () => {
    const simulate = new Set(ownFailureFiles(FOLDER, SIMULATE_PREFIX))
    expect(ownFailureFiles(FOLDER, FUZZ_PREFIX).some((file) => simulate.has(file))).toBe(false)
  })
})
