import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sampleWedding } from './demo.ts'
import {
  confirmationEmail,
  invitationEmail,
  reminderEmail,
  replyNoticeEmail,
} from './emails.ts'
import type { RsvpEmail } from './emails.ts'
import {
  EMAIL_BORDER_IDS,
  EMAIL_THEMES,
  emailThemeFor,
  parseEmailBorder,
  parseEmailTheme,
} from './email-design.ts'
import type { EmailBorderId, EmailThemeId } from './email-design.ts'
import { overviewStats, parseWedding } from './model.ts'
import type { RsvpParty, RsvpWedding } from './model.ts'

const url = 'https://piperpweddingdj.services/rsvp/sarah-and-michael/p/miller'
const dashboard = 'https://piperpweddingdj.services/rsvp/manage'

/** The motif's signature in the card: its SVG carries the 12% stroke. */
const MOTIF_MARK = /stroke-opacity%3D%220\.12%22/
/** The drawn borders' artwork: drawn at the 1.6-unit stroke. */
const BORDER_ART_MARK = /stroke-width%3D%221\.6%22/

function letters(
  wedding: RsvpWedding,
  party: RsvpParty,
): Record<string, RsvpEmail> {
  return {
    invitation: invitationEmail(wedding, party, url),
    reminder: reminderEmail(wedding, party, url),
    confirmation: confirmationEmail(wedding, party, url),
    'reply-notice': replyNoticeEmail(
      wedding,
      party,
      overviewStats(wedding, Date.now()),
      dashboard,
    ),
  }
}

function styled(
  theme: EmailThemeId,
  border: EmailBorderId,
  photo = false,
): { wedding: RsvpWedding; party: RsvpParty } {
  const wedding = sampleWedding()
  wedding.emailTheme = theme
  wedding.emailBorder = border
  if (photo) {
    wedding.photo = { version: '5', width: 1200, height: 900, bytes: 80_000 }
  }
  const party = wedding.parties[0]
  assert.ok(party)
  return { wedding, party }
}

describe('email design selection', () => {
  it('parses stored choices and falls back to Ivory + No border', () => {
    assert.equal(parseEmailTheme('sage'), 'sage')
    assert.equal(parseEmailTheme('black-tie'), 'ivory')
    assert.equal(parseEmailTheme(undefined), 'ivory')
    assert.equal(parseEmailBorder('arch-top'), 'arch-top')
    assert.equal(parseEmailBorder('scallop'), 'none')
    assert.equal(parseEmailBorder(undefined), 'none')
  })

  it('reads a record written before the choice existed as the defaults', () => {
    const wedding = sampleWedding()
    const raw = JSON.parse(JSON.stringify(wedding)) as Record<string, unknown>
    delete raw.emailTheme
    delete raw.emailBorder
    const parsed = parseWedding(raw, wedding.slug)
    assert.ok(parsed)
    assert.equal(parsed.emailTheme, 'ivory')
    assert.equal(parsed.emailBorder, 'none')
    // …and the default letter carries the motif on a white card.
    const party = parsed.parties[0]
    assert.ok(party)
    const html = confirmationEmail(parsed, party, url).html
    assert.match(html, MOTIF_MARK)
    assert.match(html, /background-color:#FFFFFF/)
  })
})

describe('the theme × border matrix', () => {
  for (const theme of EMAIL_THEMES) {
    for (const border of EMAIL_BORDER_IDS) {
      it(`${theme.name} × ${border}: motif, frame and fallbacks follow the rules`, () => {
        const { wedding, party } = styled(theme.id, border, true)
        const all = letters(wedding, party)
        for (const [kind, letter] of Object.entries(all)) {
          const html = letter.html
          // The theme's colours are on the letter.
          assert.match(html, new RegExp(theme.backdrop), kind)
          assert.match(html, new RegExp(theme.panel), kind)
          assert.match(html, new RegExp(theme.accent), kind)
          // Step-aside rule: the motif renders only with No border.
          if (border === 'none') {
            assert.match(html, MOTIF_MARK, `${kind} motif`)
          } else {
            assert.doesNotMatch(html, MOTIF_MARK, `${kind} motif`)
          }
          // The date sits in one value cell, unbroken by markup —
          // on the three letters that carry the day panel (the
          // couple's notice never did).
          if (kind !== 'reply-notice') {
            assert.match(html, />Saturday, June 12, 2027</, `${kind} date`)
          }
          // The photo rides on the invitation only.
          if (kind === 'invitation') {
            assert.match(html, /width="352" height="264"/, kind)
            assert.match(html, /alt="The couple’s photo"/, kind)
          } else {
            assert.doesNotMatch(html, /\/api\/rsvp\//, kind)
          }
          // The dark-mode tint swap rides on every card letter.
          assert.match(html, /prefers-color-scheme: dark/, kind)
          assert.match(html, new RegExp(theme.darkLabel), kind)
        }
        // Drawn borders carry their artwork; the frame borders are
        // pure cell borders and need none.
        const invitation = all.invitation.html
        if (border === 'deco-corners' || border === 'vine-corners') {
          assert.match(invitation, BORDER_ART_MARK, border)
        }
        if (border === 'arch-top') {
          assert.match(invitation, /preserveAspectRatio%3D%22none%22/)
        }
        if (border === 'pearl-dot') {
          assert.match(invitation, /r%3D%222\.4%22/)
        }
        if (border === 'double-rule' || border === 'vine-corners') {
          // Native cell borders: no Outlook-only frame is required.
          assert.doesNotMatch(invitation, /ec-frame/)
        }
      })
    }
  }

  it('gives the drawn borders an Outlook fallback frame', () => {
    const fallbacks: [EmailBorderId, RegExp][] = [
      ['deco-corners', /\.ec-frame\{border:1px solid #7E6131 !important;\}/],
      ['arch-top', /\.ec-frame\{border-top:1px solid #7E6131 !important;\}/],
      ['pearl-dot', /\.ec-frame\{border:3px dotted #7E6131 !important;\}/],
    ]
    for (const [border, css] of fallbacks) {
      const { wedding, party } = styled('ivory', border)
      const html = invitationEmail(wedding, party, url).html
      assert.match(html, /<!--\[if mso\]><style type="text\/css">/, border)
      assert.match(html, css, border)
      assert.match(html, /class="ec-frame"/, border)
    }
    // Vine Corners' hairline is a real cell border — it survives in
    // Outlook as-is, sprigs or no sprigs.
    const { wedding, party } = styled('ivory', 'vine-corners')
    const html = invitationEmail(wedding, party, url).html
    assert.match(html, /border:1px solid #E3D5BB;/)
  })
})

describe('the approved wording', () => {
  it('sets a preheader per kind', () => {
    const { wedding, party } = styled('ivory', 'none')
    const all = letters(wedding, party)
    assert.match(
      all.confirmation.html,
      /Your reply for Sarah &amp; Michael is in — here is what we have for your party, and how to change it\./,
    )
    assert.match(
      all.invitation.html,
      /Sarah &amp; Michael would love you there — Saturday, June 12, 2027 at The Glenhyrst Gardens\. Kindly reply by May 8\./,
    )
    assert.match(
      all.reminder.html,
      /A gentle reminder from Sarah &amp; Michael — they are still hoping to hear from you\. Kindly reply by May 8\./,
    )
    assert.match(
      all['reply-notice'].html,
      /The Miller Family replied for Sarah &amp; Michael — the running totals are inside\./,
    )
  })

  it('carries the nine wording changes', () => {
    const { wedding, party } = styled('ivory', 'none')
    const all = letters(wedding, party)
    // 1 — the confirmation helper gains the private-link clause.
    assert.match(
      all.confirmation.html,
      /Changed your mind\? Reply again with the button below — your private link works until the wedding day\./,
    )
    // 2 — the reminder button.
    assert.match(all.reminder.html, />RSVP now</)
    // 4 — the reminder lead gains its full stop.
    assert.match(all.reminder.html, /are still hoping to hear from you\.</)
    // 5 — reply-by is a labelled row with the full date and year.
    assert.match(all.invitation.html, />Reply by</)
    assert.match(all.invitation.html, />May 8, 2027</)
    assert.match(all.reminder.html, />May 8, 2027</)
    // 6 + 7 — allergies calmly cased under their own label, dietary
    // preferences under theirs. (Elizabeth's line: Gluten-free is a
    // preference pill in the fixture.)
    assert.match(all.confirmation.html, />Dietary</)
    assert.match(all.confirmation.html, />Gluten-free</)
    assert.doesNotMatch(all.confirmation.html, /ALLERGIES:/)
    // 8 — the notice keeps "Can't make it" and splits the meals into
    // one row each under a Meals heading.
    assert.match(all['reply-notice'].html, />Can&#39;t make it</)
    assert.match(all['reply-notice'].html, />Meals</)
    assert.match(all['reply-notice'].html, />Wild salmon × \d+</)
    assert.doesNotMatch(all['reply-notice'].html, /Meals: /)
  })

  it('sets a declined guest in warm grey, with no facts and no accent', () => {
    const { wedding, party } = styled('ivory', 'none')
    const html = confirmationEmail(wedding, party, url).html
    // Nora declined: her panel is her name and the grey pill only.
    assert.match(html, /bgcolor="#E9E4DE"/)
    assert.match(html, />Can&#39;t make it</)
    const nora = html.slice(html.indexOf('Nora Miller'))
    const panel = nora.slice(0, nora.indexOf('</table>'))
    assert.doesNotMatch(panel, />Meal</)
  })
})

describe('dark mode', () => {
  function luminance(hex: string): number {
    const value = parseInt(hex.slice(1), 16)
    const channel = (shift: number) => {
      const part = ((value >> shift) & 255) / 255
      return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
  }
  function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }

  it('every theme’s dark label tint holds 4.5:1 on the simulated dark palettes', () => {
    // The force-dark palettes simulated in FINDINGS Round 5 (Sage and
    // Slate confirmations): darkened panels and cards. The tint swap
    // must clear the line on the lightest of them.
    const darkGrounds = ['#252B20', '#232830', '#1E211B', '#1B1E24']
    for (const theme of EMAIL_THEMES) {
      for (const ground of darkGrounds) {
        assert.ok(
          contrast(theme.darkLabel, ground) >= 4.5,
          `${theme.name} label on ${ground}: ${contrast(theme.darkLabel, ground).toFixed(2)}`,
        )
      }
      // …while the raw accent is exactly the failure the fix answers.
      assert.ok(contrast(theme.accent, '#232830') < 4.5, theme.name)
    }
    assert.equal(emailThemeFor('sage').darkLabel, '#ABB2A6')
  })
})
