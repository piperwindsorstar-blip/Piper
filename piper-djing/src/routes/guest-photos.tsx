import { Link, createFileRoute } from '@tanstack/react-router'
import { DateCalendarDialog } from '../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../components/weddings/date-draft.tsx'
import { Header } from '../components/weddings/header.tsx'
import { SiteFooter } from '../components/weddings/site-footer.tsx'
import { publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/guest-photos')({
  head: () =>
    publicHead({
      path: '/guest-photos',
      title: 'The B-Sides · Guest Photos | Piper P Wedding DJ',
      description:
        'The B-Sides: every photo your guests take, in one private album, collected by one QR code. No app for guests. Included with every DJ Piper P booking.',
    }),
  component: GuestPhotos,
})

const dashItem = 'flex gap-3'

function GuestPhotos() {
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-white text-[#1a1816]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <p className="text-xs font-extrabold tracking-[0.25em] text-[#ff007f] uppercase">
              Guest Photos · DJ Piper P
            </p>
            <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight text-balance uppercase md:text-6xl">
              The B-Sides
            </h1>
            <p className="mt-3 text-xl font-bold tracking-tight text-[#1a1816] md:text-2xl">
              Every photo your guests take, in one album.
            </p>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#2e2926]">
              Your photographer can't be everywhere. Your guests are.
              They'll take hundreds of photos on the day — the tables, the
              dance floor, the stuff nobody posed for — and most of them
              never reach you. This fixes that: one QR code, and the photos
              your guests share land in one album that's yours.
            </p>
            <p className="mt-7">
              <Link
                to="/book"
                className="inline-flex min-h-11 items-center bg-[#ff007f] px-6 text-sm font-bold tracking-wide text-white uppercase transition hover:opacity-85"
              >
                Check your date →
              </Link>
            </p>
            <p className="mt-2.5 text-[13px] text-[#6f6a64]">
              The B-Sides is included with every DJ Piper P booking.
            </p>

            <div className="mt-10">
              <picture>
                <source
                  srcSet="/brand/hitchpics-logo-tagline.webp"
                  type="image/webp"
                />
                <img
                  src="/brand/hitchpics-logo-tagline.png"
                  alt="HitchPics — Capture Every Moment"
                  width={1086}
                  height={362}
                  loading="lazy"
                  decoding="async"
                  className="h-14 w-auto"
                />
              </picture>
              <p className="mt-3 text-[17px] font-bold text-[#1a1816]">
                One QR code. Every guest photo.
              </p>
              <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-[#2e2926]">
                Your B-Sides album runs on HitchPics, the guest-photo service I
                partner with — set up for you before the day, ready when
                your guests are.
              </p>
            </div>

            <section aria-labelledby="how-it-works" className="mt-14">
              <h2
                id="how-it-works"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                How it works
              </h2>
              <div className="mt-6 flex flex-wrap gap-4">
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    1 · Your QR code
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    I set up your album before the day and send you your own
                    QR code. Print it, frame it, put one on each table —
                    however you like. It's yours to print.
                  </p>
                </section>
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    2 · Guests scan &amp; send
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Guests point their phone at the code and upload. No app
                    to download, no account to make — just their name, and
                    their photos go straight in.
                  </p>
                </section>
                <section className="flex-1 basis-60 rounded-[4px] border border-[#e3ddd4] bg-white p-6">
                  <h3 className="font-display text-xl font-extrabold tracking-tight uppercase">
                    3 · You get the album
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#2e2926]">
                    Everything lands in one private gallery. Download the
                    whole album after and keep it forever.
                  </p>
                </section>
              </div>
            </section>

            <section aria-labelledby="guest-experience" className="mt-14">
              <h2
                id="guest-experience"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Part of The Guest Experience
              </h2>
              <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#2e2926]">
                Booked couples get two things working together: your{' '}
                <strong>RSVP site</strong>, where guests reply, pick their
                meals and request a song — and your{' '}
                <strong>B-Sides album</strong>, where the same guests
                send you the day back. Replies before the wedding, photos
                after it. Both set up for you.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-9">
                <div className="w-[250px] rounded-[30px] border-[10px] border-[#1a1816] bg-white px-4 pt-[18px] pb-[22px] shadow-[0_12px_32px_rgba(26,24,22,0.18)]">
                  <picture>
                    <source
                      srcSet="/brand/hitchpics-icon.webp"
                      type="image/webp"
                    />
                    <img
                      src="/brand/hitchpics-icon.png"
                      alt="HitchPics"
                      width={420}
                      height={394}
                      loading="lazy"
                      decoding="async"
                      className="mx-auto h-11 w-auto"
                    />
                  </picture>
                  <p className="mt-3.5 text-center text-[15px] font-bold">
                    Your Wedding
                  </p>
                  <p className="mt-1 text-center text-xs leading-relaxed text-[#6f6a64]">
                    Share your photos from today
                  </p>
                  <div className="mt-4 rounded-md border border-[#d8d2c7] bg-[#fffcf8] px-3 py-[11px] text-[13px] text-[#6f6a64]">
                    Your name
                  </div>
                  <div className="mt-2.5 rounded-md bg-[#ff007f] py-3 text-center text-[13px] font-bold tracking-wide text-white uppercase">
                    Add your photos
                  </div>
                  <p className="mt-3 text-center text-[11px] leading-relaxed text-[#6f6a64]">
                    No app to download — it works right in your phone's
                    browser.
                  </p>
                </div>
                <ul className="grid min-w-60 flex-1 gap-2.5">
                  {[
                    'One code for the whole wedding — tables, the bar, the guest book, wherever your guests are.',
                    'Full-size, too — photos land in your album in high resolution, not squished like a group chat.',
                    'Check in on it during the night, right from the head table.',
                  ].map((item) => (
                    <li key={item} className={dashItem}>
                      <span aria-hidden className="font-bold text-[#ff007f]">
                        —
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section aria-labelledby="whole-day" className="mt-14">
              <h2
                id="whole-day"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                The photos are a bonus. The job is the whole day.
              </h2>
              <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-[#2e2926]">
                I'm there from the ceremony sound check to the last song —
                ceremony, dinner, speeches, dance floor. A wedding books my
                whole day, so once your date's gone, it's gone.{' '}
                <Link
                  to="/book"
                  className="font-bold whitespace-nowrap text-[#ff007f] underline underline-offset-4"
                >
                  Check your date →
                </Link>
              </p>
            </section>

            <section aria-labelledby="good-to-know" className="mt-14">
              <h2
                id="good-to-know"
                className="font-display text-3xl font-extrabold tracking-tight uppercase"
              >
                Good to know
              </h2>
              <ul className="mt-5 grid gap-2.5">
                <li className={dashItem}>
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Do guests need an app?</strong> No. The code
                    opens a page in their phone's browser. They type their
                    name and upload.
                  </span>
                </li>
                <li className={dashItem}>
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Can we keep them?</strong> Yes. Download the
                    full album any time — they're yours to keep.
                  </span>
                </li>
                <li className={dashItem}>
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>How long does the album stay up?</strong> At
                    least a year. Download it early and it's yours for good.
                  </span>
                </li>
                <li className={dashItem}>
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Can anyone see our album?</strong> Only people
                    with your code or link. It's private to your wedding by
                    default.
                  </span>
                </li>
                <li className={dashItem}>
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Who's HitchPics?</strong> You'll see the
                    HitchPics name when guests upload — that's the tool I
                    use to run your album.
                  </span>
                </li>
                <li className={dashItem}>
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>Can we get this without booking you?</strong>{' '}
                    The album I set up comes with a DJ Piper P booking.
                    If your DJ is already booked, you can run the same
                    album yourselves through HitchPics — use the code{' '}
                    <strong>PIPERP30</strong> for 30% off. I get a small
                    commission if you use my code. The one thing I
                    do sell on its own is the{' '}
                    <Link
                      to="/rsvp"
                      className="font-bold text-[#ff007f] underline underline-offset-4"
                    >
                      RSVP site
                    </Link>
                    .
                  </span>
                </li>
                <li className={dashItem}>
                  <span aria-hidden className="font-bold text-[#ff007f]">—</span>
                  <span>
                    <strong>What does it cost?</strong> Nothing extra. The
                    B-Sides comes with the Main Event and After Party
                    packages.
                  </span>
                </li>
              </ul>
            </section>

            <p className="mt-12 text-sm text-[#6f6a64]">
              For weddings across Brantford, Hamilton, Paris, Cambridge and
              Brant County.
            </p>
            <p className="mt-4 border-t border-[#e3ddd4] pt-6 text-[15px] text-[#2e2926]">
              Planning your day?{' '}
              <Link
                to="/book"
                className="font-bold text-[#ff007f] underline underline-offset-4"
              >
                Check your date →
              </Link>{' '}
              · Still chasing replies?{' '}
              <Link
                to="/rsvp"
                className="font-bold text-[#ff007f] underline underline-offset-4"
              >
                See the RSVP site →
              </Link>
            </p>
            <p className="mt-6 text-[13px] text-[#6f6a64]">
              The B-Sides runs on{' '}
              <a
                href="https://hitchpics.com"
                target="_blank"
                rel="noreferrer"
                className="font-bold text-[#ff007f] underline underline-offset-4"
              >
                HitchPics
              </a>{' '}
              — Capture Every Moment.
            </p>
          </div>
        </main>
        <SiteFooter />
      </div>
    </DateDraftProvider>
  )
}
