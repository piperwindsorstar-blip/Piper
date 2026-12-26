import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { openCouplePortalDesk } from '../../lib/crm/desk.functions.ts'

/**
 * Points this browser's couple portal at the chosen couple, then opens it.
 * Without this, the portal keeps showing whichever couple was opened first.
 */
export function OpenPortalButton({
  slug,
  className,
}: {
  slug: string
  className?: string
}) {
  const open = useServerFn(openCouplePortalDesk)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={() => {
          setBusy(true)
          setError('')
          void open({ data: { slug } }).then(async (result) => {
            if (!result.ok) {
              setError(result.error)
              setBusy(false)
              return
            }
            await router.navigate({ to: '/portal' })
          })
        }}
      >
        {busy ? 'Opening…' : 'Open portal'}
      </button>
      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
    </>
  )
}
