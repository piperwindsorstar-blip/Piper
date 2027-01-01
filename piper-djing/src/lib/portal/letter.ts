import { longDate } from '../crm/dates.ts'
import type { Letter } from '../crm/mail-copy.ts'
import { publicUrl } from '../crm/safe-origin.ts'
import { pairNames } from '../crm/names.ts'

export function signInLetter(input: {
  url: string
  partnerOne: string
  partnerTwo: string
}): Letter {
  const names = pairNames(input.partnerOne, input.partnerTwo)
  return {
    subject: 'Your Piper P plan sign-in link',
    text: [
      names ? `Hi ${names},` : 'Hi,',
      '',
      'Here is your one-time sign-in link for your wedding plan:',
      input.url,
      '',
      'It works once, on the device you open it on, and it is good for 7 days. If you did not ask for it, you can ignore this email — your plan is unchanged.',
      '',
      '— Martin, DJ Piper P',
    ].join('\n'),
  }
}

export function planLetter(input: {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  slug: string
  answered: number
  total: number
  /** A send after the first: the subject says so, mirroring the plain one. */
  updated?: boolean
}): Letter {
  return {
    subject: `${input.updated ? 'Updated plan' : 'Plan'} from ${pairNames(input.partnerOne, input.partnerTwo)}`,
    text: [
      `${pairNames(input.partnerOne, input.partnerTwo)} sent their plan.`,
      `Date: ${longDate(input.eventDate)}`,
      `Answered: ${input.answered} of ${input.total}`,
      '',
      publicUrl(`/c/${input.slug}`),
    ].join('\n'),
  }
}

export function changeLetter(input: {
  partnerOne: string
  partnerTwo: string
  eventDate: string
  slug: string
  note: string
}): Letter {
  return {
    subject: `Change request from ${pairNames(input.partnerOne, input.partnerTwo)}`,
    text: [
      `${pairNames(input.partnerOne, input.partnerTwo)} asked to change a locked plan.`,
      `Date: ${longDate(input.eventDate)}`,
      input.note.trim() ? `Note: ${input.note.trim()}` : '',
      '',
      publicUrl(`/c/${input.slug}`),
    ]
      .filter((line) => line !== '')
      .join('\n'),
  }
}
