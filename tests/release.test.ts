// Release details for playtesters: the version read from package.json, and the
// "Report a bug" link that opens a new GitHub issue with details filled in.

import { describe, expect, it } from 'vitest'
// ?raw imports a file's text (a Vite feature), so the test can read the issue template.
import template from '../.github/ISSUE_TEMPLATE/bug_report.md?raw'
import packageJson from '../package.json'
import { NEW_ISSUE_URL, VERSION, VERSION_LABEL, bugReportBody, bugReportUrl } from '../src/ui/release'

const BROWSER = 'Mozilla/5.0 (Test Browser) Firefox/999.0'

describe('version', () => {
  it('comes from package.json and shows with a v in front', () => {
    expect(VERSION).toBe(packageJson.version)
    expect(VERSION_LABEL).toBe(`v${packageJson.version}`)
  })
})

describe('bug report link', () => {
  it('opens a new issue on the game repository', () => {
    const url = new URL(bugReportUrl({ seed: 123, browser: BROWSER }))
    expect(`${url.origin}${url.pathname}`).toBe(NEW_ISSUE_URL)
    expect(NEW_ISSUE_URL).toBe('https://github.com/Mayeni97/mythic-realms/issues/new')
    expect(url.searchParams.get('title')).toBe('[Bug] ')
  })

  it('fills in the version, the match seed and the browser', () => {
    const body = new URL(bugReportUrl({ seed: 123, browser: BROWSER })).searchParams.get('body')
    expect(body).toBe(bugReportBody({ seed: 123, browser: BROWSER }))
    expect(body).toContain(`## Version\n${VERSION_LABEL}\n`)
    expect(body).toContain('## Seed\n123\n')
    expect(body).toContain(`## Browser\n${BROWSER}\n`)
  })

  it('says "none" for the seed when there is no match', () => {
    expect(bugReportBody({ seed: null, browser: BROWSER })).toContain('## Seed\nnone\n')
  })

  it('has the same sections as the issue template, in the same order', () => {
    const headingsOf = (text: string) => text.match(/^## .+$/gm)
    expect(headingsOf(bugReportBody({ seed: 1, browser: BROWSER }))).toEqual(headingsOf(template))
    expect(headingsOf(template)).toEqual([
      '## What happened',
      '## What you expected',
      '## Steps to repeat it',
      '## Version',
      '## Seed',
      '## Browser',
    ])
  })

  it('keeps characters like & and # in the browser text intact', () => {
    const odd = 'Agent & Co #1 ?x=y'
    const body = new URL(bugReportUrl({ seed: 5, browser: odd })).searchParams.get('body')
    expect(body).toContain(`## Browser\n${odd}\n`)
  })
})
