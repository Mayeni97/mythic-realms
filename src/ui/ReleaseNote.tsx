// A small note for playtesters: the game's version and a "Report a bug" link
// that opens a new GitHub issue in a new tab, filled in with the version, the
// match seed (if there is one) and the browser. The start screen pins it to the
// bottom-right corner; the battle screen shows it under the CPU's name and HP,
// where it can't cover anything the player clicks.

import './release.css'
import { VERSION_LABEL, bugReportUrl } from './release'

export interface ReleaseNoteProps {
  /** The current match's seed, or null when there is no match. */
  seed: number | null
  /** Pinned to the bottom-right corner of the window, or in the normal page flow. */
  placement: 'bottom-right' | 'inline'
}

export function ReleaseNote({ seed, placement }: ReleaseNoteProps) {
  const href = bugReportUrl({ seed, browser: navigator.userAgent })
  return (
    <div className={`release-note release-note-${placement}`}>
      <span aria-label="Game version">{VERSION_LABEL}</span>
      {' · '}
      <a href={href} target="_blank" rel="noopener noreferrer">
        Report a bug
      </a>
    </div>
  )
}
