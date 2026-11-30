// Release details shown to playtesters: the game's version (from package.json)
// and a "Report a bug" link that opens a new GitHub issue with the version,
// match seed and browser already filled in. The sections match
// .github/ISSUE_TEMPLATE/bug_report.md.

import { version } from '../../package.json'

/** The game's version from package.json, for example "0.1.0". */
export const VERSION: string = version

/** The version as shown on screen, for example "v0.1.0". */
export const VERSION_LABEL = `v${VERSION}`

/** Where bug reports go. */
export const NEW_ISSUE_URL = 'https://github.com/Mayeni97/mythic-realms/issues/new'

export interface BugReportDetails {
  /** The current match's seed, or null when there is no match (the start screen). */
  seed: number | null
  /** The browser's user agent text, for example navigator.userAgent. */
  browser: string
}

/** The text a new bug report starts with. */
export function bugReportBody({ seed, browser }: BugReportDetails): string {
  return [
    '## What happened',
    '',
    '',
    '## What you expected',
    '',
    '',
    '## Steps to repeat it',
    '1. ',
    '',
    '## Version',
    VERSION_LABEL,
    '',
    '## Seed',
    seed === null ? 'none' : String(seed),
    '',
    '## Browser',
    browser,
    '',
  ].join('\n')
}

/** A link that opens a new GitHub issue with the title and body filled in. */
export function bugReportUrl(details: BugReportDetails): string {
  const params = new URLSearchParams({ title: '[Bug] ', body: bugReportBody(details) })
  return `${NEW_ISSUE_URL}?${params.toString()}`
}
