import { piperQuestionEmail } from './emails.ts'
import type { RsvpEmail } from './emails.ts'

export type CoupleQuestion = {
  id: string
  rsvpId: string
  couple: string
  text: string
  askedAt: string
  reply: string
  repliedAt: string
  /**
   * Who actually wrote the reply: 'martin' only when Martin himself did.
   * '' for replies saved before authorship was recorded, and for anything
   * the system or the Piper P team sent — those must never be labelled as
   * Martin's own words.
   */
  replyAuthor: string
}

/**
 * The byline under a reply, bound to the sender stored when the reply was
 * sent. "Martin replied" is earned only by a reply recorded as Martin's;
 * a reply recorded as the team's says so; and an older reply with no
 * sender on file gets the neutral "Replied" — never a guess.
 */
export function replyAuthorLabel(
  question: Pick<CoupleQuestion, 'reply' | 'replyAuthor'>,
): string {
  if (!question.reply) return ''
  if (question.replyAuthor === 'martin') return 'Martin replied'
  if (question.replyAuthor === 'team') return 'Piper P team replied'
  return 'Replied'
}

export function questionLetter(question: {
  rsvpId: string
  couple: string
  text: string
  askedAt: string
}): RsvpEmail {
  return piperQuestionEmail(question)
}
