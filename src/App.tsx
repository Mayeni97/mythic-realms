// Root component: moves between the start screen, pack opening, the deck
// builder and the battle. It holds the player's packs and deck, and saves them
// in browser storage whenever they change, so a refresh doesn't lose them.

import { useCallback, useState } from 'react'
import {
  createPackSession,
  discardPack,
  isOpeningDone,
  keepPack,
  keptPool,
  type Card,
  type ElementChoice,
  type PackSession,
} from './engine'
import { Battle } from './ui/Battle'
import { DeckBuilder } from './ui/DeckBuilder'
import { clearSavedPacks, loadSavedPacks, saveSavedPacks, unknownCardsMessage, type SavedPacks } from './ui/deckStorage'
import { newPackBattle, randomSeed } from './ui/matchSetup'
import { PackOpening } from './ui/PackOpening'
import { StartScreen } from './ui/StartScreen'

type Screen = 'start' | 'packs' | 'builder' | 'quickMatch' | 'packMatch'

function App() {
  const [screen, setScreen] = useState<Screen>('start')
  // Load once. A save this version can't read stays in storage untouched; the
  // start screen says why, until the player starts something that replaces it.
  const [firstLoad] = useState(loadSavedPacks)
  const [saved, setSaved] = useState<SavedPacks | null>(firstLoad.status === 'loaded' ? firstLoad.saved : null)
  const [saveMessage, setSaveMessage] = useState<string | null>(
    firstLoad.status === 'unknownCards' ? unknownCardsMessage(firstLoad.savedVersion) : null,
  )

  function update(next: SavedPacks) {
    setSaved(next)
    saveSavedPacks(next)
    setSaveMessage(null) // the unreadable save has just been replaced
  }

  function openPacks() {
    setScreen(saved && isOpeningDone(saved.session) ? 'builder' : 'packs')
  }

  function choose(choice: ElementChoice) {
    update({ session: createPackSession(randomSeed(), choice), deck: [] })
  }

  function decide(next: PackSession) {
    update({ session: next, deck: [] })
    if (isOpeningDone(next)) setScreen('builder')
  }

  function newPacks() {
    clearSavedPacks()
    setSaved(null)
    setScreen('packs')
  }

  const deck = saved?.deck
  const newMatch = useCallback((seed: number) => newPackBattle(deck ?? [], seed), [deck])

  if (screen === 'quickMatch') return <Battle />
  if (screen === 'packMatch' && saved) return <Battle newMatch={newMatch} onNewPacks={newPacks} />
  if (screen === 'builder' && saved) {
    return (
      <DeckBuilder
        pool={keptPool(saved.session)}
        deck={saved.deck}
        onDeckChange={(next: Card[]) => update({ ...saved, deck: next })}
        onStart={() => setScreen('packMatch')}
        onNewPacks={newPacks}
      />
    )
  }
  if (screen === 'packs') {
    return (
      <PackOpening
        session={saved?.session ?? null}
        onChoose={choose}
        onKeep={() => saved && decide(keepPack(saved.session))}
        onDiscard={() => saved && decide(discardPack(saved.session))}
      />
    )
  }
  return (
    <StartScreen
      hasSavedPacks={saved !== null}
      saveMessage={saveMessage}
      onOpenPacks={openPacks}
      onQuickMatch={() => setScreen('quickMatch')}
    />
  )
}

export default App
