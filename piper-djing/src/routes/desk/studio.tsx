import { Link, createFileRoute } from '@tanstack/react-router'
import { DeskTitle, deskCard } from '../../components/desk-ui.tsx'
import { deskHead } from '../../lib/desk-head.ts'
import { STUDIO_GROUPS } from '../../lib/desk-nav.ts'

export const Route = createFileRoute('/desk/studio')({
  head: () => deskHead('Studio · DJ Piper P'),
  component: StudioPage,
})

/**
 * The set-once shelf (Nov 27, 2026 simplification): everything that used
 * to crowd the desk nav lives here as big tiles — still one tap away,
 * just not in the daily four.
 */
function StudioPage() {
  return (
    <div className="grid gap-8">
      <DeskTitle kicker="Studio" title="Set once, rarely touched">
        The pages you open a few times a year. Your daily desk is Today,
        Bookings, Money and RSVP — everything else is here.
      </DeskTitle>
      {STUDIO_GROUPS.map((group) => (
        <section key={group.name} aria-label={group.name} className="grid gap-3">
          <h2 className="font-display text-2xl font-extrabold">{group.name}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`${deskCard} grid gap-1 transition hover:border-[#ff007f]`}
              >
                <span className="text-lg font-bold">{link.name}</span>
                <span className="text-sm text-plum-muted">{link.desc}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
