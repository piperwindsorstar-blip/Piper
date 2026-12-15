import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { rsvpInviteSearch } from './invite-search.ts'

/**
 * Claude's challenge on the { code?: string } change: moving from a
 * fabricated '' to an absent value is only safe if nothing downstream
 * compares against '' — '' and undefined part ways exactly there.
 * These tests pin the equivalence and keep the comparison out.
 */

/** The pre-change validator: a missing code came back as ''. */
function beforeChange(search: Record<string, unknown>): string {
  return typeof search.code === 'string' ? search.code.slice(0, 20) : ''
}

describe('invite code search param', () => {
  it('coalesces to exactly what the old validator produced, for every shape', () => {
    const shapes: Record<string, unknown>[] = [
      {},
      { code: '' },
      { code: 'ABC123' },
      { code: 'a'.repeat(40) },
      { code: 42 },
      { code: null },
      { code: undefined },
      { code: ['x'] },
      { other: 'ABC123' },
    ]
    for (const shape of shapes) {
      assert.equal(rsvpInviteSearch(shape).code ?? '', beforeChange(shape))
    }
  })

  it('omits the key entirely when there is no code, so links stay bare', () => {
    assert.deepEqual(rsvpInviteSearch({}), {})
    assert.deepEqual(rsvpInviteSearch({ code: '' }), {})
    assert.deepEqual(rsvpInviteSearch({ code: 'ABC123' }), { code: 'ABC123' })
  })

  it('no RSVP code path compares the search code against an empty string', () => {
    const files = [
      'src/routes/rsvp/$slug/index.tsx',
      'src/components/rsvp/manage.tsx',
      'src/components/rsvp/guest-home.tsx',
      'src/lib/rsvp/rsvp.functions.ts',
      'src/lib/rsvp/invite-search.ts',
    ]
    for (const file of files) {
      const source = readFileSync(file, 'utf8')
      assert.ok(
        !/code\s*===?\s*''/.test(source) && !/''\s*===?\s*[\w.]*code/.test(source),
        `${file} compares a code against ''`,
      )
    }
    // The one consumer coalesces undefined to '' before the guest home
    // sees it, and the gate itself only ever asks "is there a code?".
    const route = readFileSync('src/routes/rsvp/$slug/index.tsx', 'utf8')
    assert.ok(route.includes('autoCode={code ?? \'\'}'))
    const gate = readFileSync('src/components/rsvp/guest-home.tsx', 'utf8')
    assert.ok(gate.includes('if (!autoCode || tried.current) return'))
  })
})
