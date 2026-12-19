import { articleJsonLd } from '../../lib/seo.ts'
import site from '../../lib/og/site.json' with { type: 'json' }
import { ArticleFooter, ArticleHeader, CheckerCta } from './article-chrome.tsx'

export const RECAP_HEADLINE = 'A Night at River’s Edge, Paris'
export const RECAP_DESCRIPTION =
  'DJ Piper P plays River’s Edge in Paris, Ontario more than any other room — his own couples’ weddings and Pynx weddings both. From the booth: the window wall over the Grand River, the setup, and why the floor stays full.'
export const RECAP_IMAGE = `${site.url}/photos/rivers-edge-dancefloor-lift.jpg`

/** /rivers-edge-wedding-dj — the approved mockup, ported as-is. */
export function RiversEdgePage() {
  return (
    <div className="article article--recap">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: articleJsonLd({
            path: '/rivers-edge-wedding-dj',
            headline: RECAP_HEADLINE,
            description: RECAP_DESCRIPTION,
            image: RECAP_IMAGE,
          }),
        }}
      />
      <ArticleHeader />
      <main>
        <section className="hero">
          <div className="wrap">
            <p className="eyebrow">Recent nights · River’s Edge, Paris</p>
            <h1>
              A night at <span className="pink">River’s Edge</span>
            </h1>
            <p className="lede">
              Of all the rooms I play, this is the one I know best. River’s Edge in Paris is where I
              DJ more than anywhere else — my own couples’ weddings and Pynx weddings both — and{' '}
              <strong>
                from the booth, it might be the best-shaped party room in Brant County
              </strong>
              . Here’s what a night there actually looks like.
            </p>
          </div>
        </section>

        <div className="wrap">
          <div className="heroimg">
            <img
              src="/photos/rivers-edge-dancefloor-lift.jpg"
              alt="A guest lifted above a full dancefloor at River's Edge, Paris"
            />
          </div>
          <p className="caption">
            The floor at River’s Edge, mid-party. Photo from a recent Piper P night in the room —
            couples’ names stay off the internet until they say otherwise.
          </p>

          <div className="facts">
            <div className="fact">
              <span>The venue</span>
              <p>
                River’s Edge
                <br />
                97 Grand River St N, Paris, Ontario
              </p>
            </div>
            <div className="fact">
              <span>The room</span>
              <p>Window wall over the Grand River, brick, beams — and a floor that fills fast</p>
            </div>
            <div className="fact">
              <span>My history there</span>
              <p>
                The venue I play most — own Piper P weddings and Pynx weddings, season after season
              </p>
            </div>
          </div>

          <div className="body">
            <h2>The room</h2>
            <p>
              River’s Edge has the thing most venues are trying to fake:{' '}
              <strong>a window wall looking over the Grand River</strong>, so the room starts the
              evening golden and ends it glowing. Dinner happens under the beams with the river
              going dark outside, and by the time the lights drop, the brick walls take uplighting
              beautifully — the whole room changes colour with the night.
            </p>

            <h2>The setup</h2>
            <p>
              My part starts hours before anyone arrives. The booth goes in, the speakers go up,
              and everything is{' '}
              <strong>set up and sound-checked before the first guest walks in</strong> — so when
              the room fills, there’s no one tripping over cables or watching a DJ wrestle a laptop.
              Couples plan the night with me ahead of time: the timeline, the must-plays, and the
              do-not-play list, honoured full stop.
            </p>

            <div className="photo2">
              <img
                src="/photos/rivers-edge-head-table-golden-hour.jpg"
                alt="The head table at River's Edge at golden hour, light coming through the window wall"
              />
            </div>
            <p className="caption">
              The head table at golden hour, the river light doing half the decorating.
            </p>

            <h2>The floor</h2>
            <p>
              Some rooms fight you. This one doesn’t. The dancefloor sits right where the energy of
              the room collects, and once the first dance opens it up,{' '}
              <strong>it tends to stay full</strong> — grandparents for the early songs, the whole
              room by the end of the night, and that last-song feeling where nobody wants to be the
              first to leave.
            </p>
            <p>
              That’s the job, honestly: read the room in front of you, keep the floor full, and let
              a great venue do what it does. River’s Edge makes that easy — which is exactly why I
              keep coming back.
            </p>
          </div>

          <div className="pull">
            <p>
              Booked at River’s Edge? Then half the atmosphere is already handled.{' '}
              <span className="pink">The other half is the music.</span>
            </p>
          </div>
        </div>

        <CheckerCta
          heading="Marrying at River’s Edge?"
          text="I know the room, the load-in, and the way a night flows there. First question: is your date open?"
        />
      </main>
      <ArticleFooter />
    </div>
  )
}
