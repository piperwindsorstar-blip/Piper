import { Link } from '@tanstack/react-router'
import { articleJsonLd } from '../../lib/seo.ts'
import { ArticleFooter, ArticleHeader, CheckerCta } from './article-chrome.tsx'

export const GUIDE_HEADLINE = 'How to Choose a Wedding DJ (Without the Sales Pitch)'
export const GUIDE_DESCRIPTION =
  'Six questions that actually decide whether your wedding night works — what a good answer sounds like, what to walk away from, and how DJ Piper P scores on his own list. For couples in Brantford & Brant County comparing wedding DJs.'

const QUESTIONS: {
  n: string
  q: string
  good: string
  watch: string
}[] = [
  {
    n: 'Question 1',
    q: '“Is there a contract — and is my date held in writing?”',
    good: 'Yes. A written agreement, a deposit, and your date held for you alone — not “pencilled in,” not a handshake over DM.',
    watch:
      '“We’ll pencil you in.” If it’s not in writing, your date isn’t held — it’s a rumour.',
  },
  {
    n: 'Question 2',
    q: '“What happens if your gear dies mid-song?”',
    good: 'Backup speakers, a backup laptop and mixer, spare cables — a second system in the vehicle, ready to swap in while the floor keeps moving.',
    watch:
      'One speaker, one laptop, no backup. Gear fails at weddings the same way it fails everywhere else — the only question is whether anyone notices.',
  },
  {
    n: 'Question 3',
    q: '“Will you honour our do-not-play list?”',
    good: 'Absolutely — full stop. Your do-not-play list is law, and your must-plays get played. It’s your night, not their showcase.',
    watch:
      '“I play what gets people dancing.” Translation: you’ll hear what they like, whether it’s on your list or not.',
  },
  {
    n: 'Question 4',
    q: '“Who exactly is showing up on the day?”',
    good: 'A name — the same person you’ve been talking to, named in the agreement. You booked a person, not a roster.',
    watch:
      'Companies that won’t tell you who your DJ is until the week of. You could be getting their best — or whoever was free.',
  },
  {
    n: 'Question 5',
    q: '“How do we plan the music with you?”',
    good: 'A planning meeting before the day, plus planning materials to work through together — timeline, must-plays, do-not-plays, and the moments that matter, all sorted in advance.',
    watch:
      '“Just send me your songs the week of.” That’s not a plan; that’s homework dumped on you at the busiest moment.',
  },
  {
    n: 'Question 6',
    q: '“Can I verify your reviews?”',
    good: '“Here’s my Google profile — read them yourself.” Public reviews, on a platform the DJ doesn’t control, from weddings you can actually check.',
    watch:
      'Screenshots of five-star quotes sent in a DM, with no link and no way to confirm a single one is real.',
  },
]

const RED_FLAGS = [
  'No contract, or a “contract” that’s just a text thread',
  'A price far below everyone else, no deposit, all night',
  'Won’t say who is actually DJing your wedding',
  'One speaker, one laptop, no backup of anything',
  'Brushes off your do-not-play list',
  'Reviews you can’t verify anywhere public',
]

const SCORECARD = [
  'Contract in writing, with your date held — and a free 30-day hold while you decide',
  'Backup gear on board, not back at home',
  'Your do-not-play list honoured, full stop',
  'The DJ you talk to is the DJ who shows up: me, Martin',
  'A planning meeting and planning materials to build your night',
  'Set up and sound-checked before your guests arrive',
  '30+ weddings a year across Brantford & Brant County',
  'Google reviews you can verify yourself — 5.0 from 8 reviews',
]

/** /choosing-a-wedding-dj — the approved mockup, ported as-is. */
export function GuidePage() {
  return (
    <div className="article article--guide">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: articleJsonLd({
            path: '/choosing-a-wedding-dj',
            headline: GUIDE_HEADLINE,
            description: GUIDE_DESCRIPTION,
          }),
        }}
      />
      <ArticleHeader />
      <main>
        <section className="hero">
          <div className="wrap">
            <p className="eyebrow">A straight-talking guide</p>
            <h1>
              How to choose a wedding DJ <span className="pink">(without the sales pitch)</span>
            </h1>
            <p className="lede">
              Most couples book exactly one DJ in their lives, and most DJ websites are built to
              sell, not to help you compare. So here’s the honest version:{' '}
              <strong>six questions that actually decide whether your night works</strong>, what a
              good answer sounds like, and what to walk away from. Ask every DJ you’re considering
              — including me.
            </p>
          </div>
        </section>

        <div className="wrap">
          <div className="rule" />
        </div>

        <section>
          <div className="wrap">
            <h2>The six questions</h2>
            <p className="sub">
              Price matters, but it’s the worst first question — a cheap DJ with no contract and no
              backup gear is the most expensive mistake you can book. Start here instead.
            </p>
            {QUESTIONS.map((item) => (
              <div className="qcard" key={item.n}>
                <span className="qnum">{item.n}</span>
                <h3>{item.q}</h3>
                <p className="good">
                  <b>A good answer sounds like:</b> {item.good}
                </p>
                <div className="watch">
                  <p>
                    <b>Watch out for:</b> {item.watch}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="wrap">
          <div className="rule" />
        </div>

        <section>
          <div className="wrap">
            <div className="flags">
              <h2>Red flags, quickly</h2>
              <ul>
                {RED_FLAGS.map((flag) => (
                  <li key={flag}>{flag}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <div className="wrap">
          <div className="rule" />
        </div>

        <section>
          <div className="wrap">
            <div className="scorecard">
              <h2>Where I land on my own list</h2>
              <p>
                It would be a bit rich to write this guide and then dodge it. Here’s Piper P against
                the same six questions:
              </p>
              <ul>
                {SCORECARD.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <div className="honest">
                <b>Don’t take my word for any of it.</b> Run me through the same six questions when
                we talk — that’s the entire point of the list.
              </div>
            </div>
            <p className="morelink">
              Want to see one of these nights in a real room?{' '}
              <Link to="/rivers-edge-wedding-dj">
                Read about a night at River’s Edge, Paris — the venue I play most.
              </Link>
            </p>
          </div>
        </section>

        <CheckerCta
          heading="Getting married in Brantford or Brant County?"
          text="Start with the only answer that matters first: is your date open?"
        />
      </main>
      <ArticleFooter />
    </div>
  )
}
