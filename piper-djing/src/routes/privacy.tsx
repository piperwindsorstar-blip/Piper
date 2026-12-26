import { createFileRoute } from '@tanstack/react-router'
import { DateCalendarDialog } from '../components/weddings/date-calendar.tsx'
import { DateDraftProvider } from '../components/weddings/date-draft.tsx'
import { Header } from '../components/weddings/header.tsx'
import { SiteFooter } from '../components/weddings/site-footer.tsx'
import { PUBLIC_EMAIL } from '../lib/crm/defaults.ts'
import { publicHead } from '../lib/seo.ts'

export const Route = createFileRoute('/privacy')({
  head: () =>
    publicHead({
      path: '/privacy',
      title: 'Privacy Policy | Piper P Wedding DJ',
      description:
        'How Piper P Wedding DJ handles the information you share when you inquire or book, and how the private TimeTree Sync tool uses Google Calendar data.',
    }),
  component: PrivacyPage,
})

const h2 =
  'mt-10 font-display text-2xl font-extrabold tracking-tight text-[#1a1816] uppercase'
const p = 'mt-3 text-[15px] leading-relaxed text-[#2e2926]'
const pageLink =
  'font-semibold text-[#ff007f] underline underline-offset-2 hover:text-[#1a1816]'

function PrivacyPage() {
  return (
    <DateDraftProvider>
      <div className="weddings min-h-screen overflow-x-clip bg-paper font-sans text-ink">
        <Header sectionBase="/weddings" />
        <DateCalendarDialog />
        <main className="bg-white text-[#1a1816]">
          <div className="mx-auto w-full max-w-[880px] px-5 py-16">
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-balance uppercase md:text-5xl">
              Privacy Policy
            </h1>
            <p className={p}>
              Last updated: November 22, 2026. This page explains what
              information Piper P Wedding DJ collects through this website,
              how it is used, and how a private calendar tool we operate uses
              Google data.
            </p>

            <h2 className={h2}>Information you send us</h2>
            <p className={p}>
              When you check a date, send an inquiry, or book through this
              site, we receive the details you provide: your names, email
              address, phone number if you give one, and the details of your
              event. We use that information only to reply to you, hold and
              manage your date, plan your event, and keep our booking
              records. We do not sell your personal information, and we do
              not share it with anyone except where needed to provide the
              service (for example, payment processing) or where the law
              requires it.
            </p>

            <h2 className={h2}>Payments</h2>
            <p className={p}>
              Card payments are processed by Stripe. Your card details go
              directly to Stripe and are never stored on our systems.
              E-transfer and cash payments are recorded only as amounts and
              dates against your booking.
            </p>

            <h2 className={h2}>TimeTree Sync and Google Calendar</h2>
            <p className={p}>
              TimeTree Sync is a private tool operated by Martin Piper for
              his own accounts. It copies events from his TimeTree family
              calendar into one dedicated Google Calendar named
              &ldquo;TimeTree &mdash; Family&rdquo; in his own Google account,
              so family events appear alongside his other calendars.
            </p>
            <p className={p}>
              The tool accesses Google Calendar only through the
              calendar-events permission, and only for that one calendar: it
              creates, updates, and deletes the synced copies of his TimeTree
              events. Event data moves only between his TimeTree account and
              his Google account. It is never sold, shared with third
              parties, or used for advertising.
            </p>
            <p className={p}>
              The tool&rsquo;s sign-in tokens are stored on the
              operator&rsquo;s own computer, and access can be revoked at any
              time from the Google Account permissions page
              (myaccount.google.com/permissions), which immediately stops the
              sync.
            </p>
            <p className={p}>
              TimeTree Sync&rsquo;s use and transfer to any other app of
              information received from Google APIs will adhere to the Google
              API Services User Data Policy, including the Limited Use
              requirements.
            </p>

            <h2 className={h2}>Questions</h2>
            <p className={p}>
              Questions about this policy, or a request to update or delete
              the information you sent us, can go to{' '}
              <a href={`mailto:${PUBLIC_EMAIL}`} className={pageLink}>
                {PUBLIC_EMAIL}
              </a>
              . Changes to this policy will be posted on this page.
            </p>
          </div>
        </main>
        <SiteFooter />
      </div>
    </DateDraftProvider>
  )
}
