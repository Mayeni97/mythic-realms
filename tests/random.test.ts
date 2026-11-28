import { describe, expect, it } from 'vitest'
import { shuffle } from '../src/engine'
import { newMatch } from './helpers'

const numbers = Array.from({ length: 40 }, (_, i) => i)

describe('seeded shuffle', () => {
  it('gives the same order for the same seed', () => {
    expect(shuffle(numbers, 123).result).toEqual(shuffle(numbers, 123).result)
  })

  it('gives a different order for a different seed', () => {
    expect(shuffle(numbers, 123).result).not.toEqual(shuffle(numbers, 456).result)
  })

  it('keeps every card and does not change the input', () => {
    const copy = [...numbers]
    const { result } = shuffle(numbers, 7)
    expect(numbers).toEqual(copy)
    expect([...result].sort((a, b) => a - b)).toEqual(numbers)
  })

  it('creates identical matches from the same seed', () => {
    expect(newMatch(99)).toEqual(newMatch(99))
  })
})
