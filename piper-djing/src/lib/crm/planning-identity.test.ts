import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parsePlanning } from './planning.ts'
import type { PlanningSeed } from './planning.ts'

/**
 * The identity guard: a stored plan can never surface another
 * couple's names or wedding date. Regression tests for the real
 * incident — CJ & Laura's stored plan carried coupleNames
 * "Cobi and Cameron" and weddingDate "17 July 2027" (Cobi &
 * Cameron's day) from a bad seed in the transfer era, and every
 * surface that renders the plan's own answers showed them. The
 * booking is the identity of record: a stored value that shares no
 * name token with the booking's partners, or that parses to a
 * different day than the booking's date, is replaced by the
 * booking's value at parse time. Legitimate restyles — a fuller
 * name the couple wants said out loud — keep a partner's name and
 * pass untouched.
 */

const CJ_SEED: PlanningSeed = {
  coupleNames: 'CJ and Laura',
  email: 'cjmccowell@gmail.com',
  phone: '2898089839',
  weddingDate: '12 March 2027',
  venueName: 'Rivers Edge',
}

const COBI_SEED: PlanningSeed = {
  coupleNames: 'Cobi and Cameron',
  email: 'c.c.taylor4464@gmail.com',
  phone: '',
  weddingDate: '17 July 2027',
  venueName: 'The Lavender Farm',
}

describe('plan identity guard', () => {
  it("another couple's names and date in CJ & Laura's stored plan never parse through", () => {
    const { planning } = parsePlanning(
      JSON.stringify({
        coupleNames: 'Cobi and Cameron',
        weddingDate: '17 July 2027',
        email: 'cjmccowell@gmail.com',
        genres: 'Punk, FutureFunk',
      }),
      CJ_SEED,
    )
    assert.equal(planning.coupleNames, 'CJ and Laura')
    assert.equal(planning.weddingDate, '12 March 2027')
    // The couple's own answers are untouched by the guard.
    assert.equal(planning.genres, 'Punk, FutureFunk')
  })

  it("Cobi & Cameron's own stored values pass untouched", () => {
    const { planning } = parsePlanning(
      JSON.stringify({
        coupleNames: 'Cobi and Cameron',
        weddingDate: '17 July 2027',
      }),
      COBI_SEED,
    )
    assert.equal(planning.coupleNames, 'Cobi and Cameron')
    assert.equal(planning.weddingDate, '17 July 2027')
  })

  it('a fuller restyle of the couple’s own names is kept', () => {
    const { planning } = parsePlanning(
      JSON.stringify({
        coupleNames: 'Roxana & Ibrahim Ulu',
        weddingDate: '29 October 2026',
      }),
      {
        coupleNames: 'Roxana and Ibu',
        email: '',
        phone: '',
        weddingDate: '29 October 2026',
        venueName: "River's Edge at The Arlington",
      },
    )
    assert.equal(planning.coupleNames, 'Roxana & Ibrahim Ulu')
    assert.equal(planning.weddingDate, '29 October 2026')
  })

  it('names with added surnames are kept', () => {
    const { planning } = parsePlanning(
      JSON.stringify({
        coupleNames: 'Samantha Shaw and Blair Wickett',
        weddingDate: '30 October 2027',
      }),
      {
        coupleNames: 'Samantha and Blair',
        email: '',
        phone: '',
        weddingDate: '30 October 2027',
        venueName: 'Southwood Estate',
      },
    )
    assert.equal(planning.coupleNames, 'Samantha Shaw and Blair Wickett')
  })

  it('the same day in ISO form is kept as written', () => {
    const { planning } = parsePlanning(
      JSON.stringify({ weddingDate: '2027-03-12' }),
      CJ_SEED,
    )
    assert.equal(planning.weddingDate, '2027-03-12')
  })

  it('a different day in US long form is replaced by the booking date', () => {
    const { planning } = parsePlanning(
      JSON.stringify({ weddingDate: 'July 17, 2027' }),
      CJ_SEED,
    )
    assert.equal(planning.weddingDate, '12 March 2027')
  })

  it('an unreadable date answer is left alone — mismatch unproven', () => {
    const { planning } = parsePlanning(
      JSON.stringify({ weddingDate: 'sometime in spring' }),
      CJ_SEED,
    )
    assert.equal(planning.weddingDate, 'sometime in spring')
  })

  it('an identity-free seed (the suggestion reader) changes nothing', () => {
    const { planning } = parsePlanning(
      JSON.stringify({
        coupleNames: 'Cobi and Cameron',
        weddingDate: '17 July 2027',
      }),
      { coupleNames: '', email: '', phone: '', weddingDate: '', venueName: '' },
    )
    assert.equal(planning.coupleNames, 'Cobi and Cameron')
    assert.equal(planning.weddingDate, '17 July 2027')
  })
})
