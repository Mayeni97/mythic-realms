// @vitest-environment jsdom
// Component tests for the Card: it shows the right name, cost and stats,
// and the compact board layout shows only the name, art and stats.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCard } from '../../src/engine'
import { Card } from '../../src/ui/Card'
import { GALE_HAWK, SKY_WARDEN, TEST_WALL } from '../fixtures/testCards'

afterEach(cleanup)

describe('Card', () => {
  const drake = getCard('fire-young-fire-drake')

  it('shows the name, mana cost and printed stats', () => {
    render(<Card card={drake} />)

    expect(screen.getByText(drake.name)).toBeTruthy()
    expect(screen.getByLabelText('Mana cost').textContent).toBe(String(drake.cost))
    expect(screen.getByLabelText('HP').textContent).toContain(String(drake.hp))
    expect(screen.getByLabelText('ATK').textContent).toContain(String(drake.attack))
    expect(screen.getByLabelText('DEF').textContent).toContain(String(drake.defense))
  })

  it('shows current HP and a cracked DEF icon once defense hits 0', () => {
    render(<Card card={drake} hp={1} defense={0} />)

    expect(screen.getByLabelText('HP').textContent).toContain('1')
    const def = screen.getByLabelText('DEF broken')
    expect(def.className).toContain('cracked')
  })

  it('can be reached with Tab and pressed with Enter or Space when clickable', () => {
    const onClick = vi.fn()
    render(<Card card={drake} onClick={onClick} />)
    const card = screen.getByRole('button', { name: drake.name })

    expect(card.tabIndex).toBe(0)
    fireEvent.keyDown(card, { key: 'Enter' })
    fireEvent.keyDown(card, { key: ' ' })
    fireEvent.keyDown(card, { key: 'a' })
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('is not focusable when it has no click handler', () => {
    render(<Card card={drake} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByLabelText(drake.name).hasAttribute('tabindex')).toBe(false)
  })

  it('gives Guard creatures a shield style border and Flying creatures a wing icon', () => {
    const { rerender } = render(<Card card={TEST_WALL} />)
    expect(screen.getByLabelText(TEST_WALL.name).className).toContain('keyword-guard')
    expect(screen.queryByRole('img', { name: 'Flying' })).toBeNull()

    rerender(<Card card={GALE_HAWK} />)
    expect(screen.getByLabelText(GALE_HAWK.name).className).not.toContain('keyword-guard')
    expect(screen.getByRole('img', { name: 'Flying' })).toBeTruthy()

    rerender(<Card card={SKY_WARDEN} />)
    expect(screen.getByLabelText(SKY_WARDEN.name).className).toContain('keyword-guard')
    expect(screen.getByRole('img', { name: 'Flying' })).toBeTruthy()
  })

  it('shows each effect as one short line in the ability text', () => {
    const imp = getCard('fire-ember-imp')
    render(<Card card={imp} />)

    expect(screen.getByText('When summoned: deal 1 damage to a random enemy creature.')).toBeTruthy()
  })

  it('shows a spell with no stats bar, its effects, and Spell on the type line', () => {
    const fireball = getCard('fire-fireball')
    const { container } = render(<Card card={fireball} />)

    expect(container.querySelector('.card-stats')).toBeNull()
    expect(screen.queryByLabelText('HP')).toBeNull()
    expect(container.querySelector('.card-type')!.textContent).toBe('Spell')
    expect(screen.getByText('Deal 4 damage to a random enemy creature.')).toBeTruthy()
    expect(screen.getByText('Deal 2 damage to the enemy player.')).toBeTruthy()
  })

  it('shows a trap with no stats bar, its trigger in each effect line, and Trap on the type line', () => {
    const ward = getCard('light-mirror-ward')
    const { container } = render(<Card card={ward} />)

    expect(container.querySelector('.card-stats')).toBeNull()
    expect(container.querySelector('.card-type')!.textContent).toBe('Trap')
    expect(screen.getByText('When an enemy attacks: cancel the attack.')).toBeTruthy()
    expect(screen.getByText('When an enemy attacks: deal 3 damage to the attacker.')).toBeTruthy()
  })

  it('shows only the name, art and stats when compact, with the full text in the tooltip', () => {
    const { container } = render(<Card compact card={drake} hp={2} attack={5} defense={1} />)
    const card = screen.getByLabelText(drake.name)

    expect(card.className).toContain('compact')
    expect(screen.getByText(drake.name)).toBeTruthy()
    expect(screen.getByLabelText('HP').textContent).toContain('2')
    expect(screen.getByLabelText('ATK').textContent).toContain('5')
    expect(screen.getByLabelText('DEF').textContent).toContain('1')
    // No cost, text box or type line on the board.
    expect(screen.queryByLabelText('Mana cost')).toBeNull()
    expect(container.querySelector('.card-text')).toBeNull()
    expect(container.querySelector('.card-type')).toBeNull()
    // Hovering still shows the name and the type line.
    expect(card.title).toContain(drake.name)
    expect(card.title).toContain(`creature · ${drake.family}`)
  })
})
