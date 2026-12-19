import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { PlanSheet } from '../../../../components/portal/plan-sheet.tsx'
import { deskGhost } from '../../../../components/desk-ui.tsx'
import { getCouplePortalDesk } from '../../../../lib/crm/desk.functions.ts'
import { deskHead } from '../../../../lib/desk-head.ts'
import { longDate } from '../../../../lib/crm/dates.ts'
import { pairNames } from '../../../../lib/crm/names.ts'
import { isCeremonyPackage } from '../../../../lib/crm/planning.ts'
import type { Planning } from '../../../../lib/crm/planning.ts'
import { overallProgress } from '../../../../lib/portal/progress.ts'
import { outsideAisleAnswers } from '../../../../lib/portal/sheet-lines.ts'
import type { OutsideAisleAnswer } from '../../../../lib/portal/sheet-lines.ts'
import {
  songListFilename,
  songListM3u8,
} from '../../../../lib/portal/song-export.ts'

export const Route = createFileRoute('/desk/portals/$slug/plan')({
  // Private page: its data loading rides in the same lazy chunk as its
  // screen, so the server calls it imports stay off the public pages.
  codeSplitGroupings: [['loader', 'component']],
  head: () => {
    const head = deskHead('Wedding plan · DJ Piper P')
    return {
      ...head,
    }
  },
  loader: async ({ params }) => {
    const page = await getCouplePortalDesk({ data: { slug: params.slug } })
    if (!page) throw notFound()
    return page
  },
  component: DeskPlanPage,
})

function DeskPlanPage() {
  const page = Route.useLoaderData()
  const ceremonyOnly = isCeremonyPackage(page.packageId)
  const progress = overallProgress(page.planning, page.master, ceremonyOnly)
  // Desk only, never the couple's sheet or the share link: what an
  // Aisle couple answered outside the ceremony (say, before a
  // downgrade) stays readable here even though their day is filtered.
  const outside = ceremonyOnly ? outsideAisleAnswers(page.planning) : []
  return (
    <>
    <PlanSheet
      partnerOne={page.partnerOne}
      partnerTwo={page.partnerTwo}
      eventDate={page.eventDate}
      packageName={page.packageName}
      venueName={page.venueName}
      planning={page.planning}
      percent={progress.percent}
      prepared={page.today}
      ceremonyOnly={ceremonyOnly}
      actions={
        <>
          <Link
            to="/desk/portals/$slug"
            params={{ slug: page.slug }}
            className={deskGhost}
          >
            Edit answers
          </Link>
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-[#161616]"
            onClick={() => window.print()}
          >
            Download PDF
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-[#161616]"
            onClick={() => downloadSongList(page)}
          >
            Download song list
          </button>
        </>
      }
    />
    {outside.length > 0 ? <OutsideAisleSection answers={outside} /> : null}
    </>
  )
}

/**
 * Desk only: the wedding's songs as an .m3u8 for Martin's DJ
 * software, generated in the browser from the plan on screen — the
 * same Blob-and-anchor download the Desk's other exports use. The
 * couple never sees this; their surfaces have no such action.
 */
function downloadSongList(page: {
  planning: Planning
  partnerOne: string
  partnerTwo: string
  eventDate: string
  packageId: string
}) {
  const text = songListM3u8(page.planning, {
    couple: pairNames(page.partnerOne, page.partnerTwo, '&'),
    dateLabel: longDate(page.eventDate),
    ceremonyOnly: isCeremonyPackage(page.packageId),
  })
  const blob = new Blob([text], { type: 'audio/x-mpegurl;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = songListFilename(
    page.partnerOne,
    page.partnerTwo,
    page.eventDate,
  )
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/**
 * Collapsed by default, read-only, Desk only: the answers an Aisle
 * couple gave outside the ceremony. Not part of the printed sheet —
 * it is Martin's reference for what they told him before the day was
 * cut down to the ceremony, not something the night runs from.
 */
function OutsideAisleSection({ answers }: { answers: OutsideAisleAnswer[] }) {
  return (
    <details className="no-print mx-auto mt-4 max-w-[820px] rounded-3xl border border-white/10 px-5 py-4">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">
        {`Outside The Aisle · ${answers.length} ${
          answers.length === 1 ? 'answer' : 'answers'
        } from the rest of the day`}
      </summary>
      <ul className="grid gap-3 pb-2">
        {answers.map((answer, index) => (
          <li
            key={`${answer.label}-${index}`}
            className="border-t border-white/10 pt-3 text-sm"
          >
            <p className="font-semibold">
              {answer.label}
              <span className="ml-2 font-normal text-white/60">
                {answer.chapter}
                {answer.time ? ` · ${answer.time}` : ''}
              </span>
            </p>
            {answer.lines.map((line, lineIndex) => (
              <p key={lineIndex} className="mt-1 text-white/80">
                {line}
              </p>
            ))}
            {answer.notes ? (
              <p className="mt-1 text-white/60">{answer.notes}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  )
}
