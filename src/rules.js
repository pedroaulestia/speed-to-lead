// The rules: what the bot asks, who gets each contact and what happens when nobody calls.
//
// step() takes what just happened and returns what has to happen next. It never sends a message,
// reads a clock or saves a file. The demo page, the tests and the WhatsApp server all use this file.

import { addWorkingMinutes, isOpen, nextOpening, workingMinutes } from './hours.js'

/**
 * @typedef {import('./hours.js').Hours} Hours
 * @typedef {{ id: string, name: string, cities: string[], phone?: string, away?: boolean }} Person
 * @typedef {object} Config
 * @property {Person[]} team
 * @property {string} manager        The id of the person who gets a contact when nobody else is left.
 * @property {Hours} hours
 * @property {number} minutesToCall  Working minutes each person has before the contact moves on.
 * @property {number} daysToGiveUp   Days without a call before the contact is marked as cold.
 *
 * @typedef {object} Contact
 * @property {string} phone
 * @property {string} name
 * @property {string} need
 * @property {string} city
 * @property {'name' | 'need' | 'city' | null} asking  The question the bot is waiting on.
 * @property {string | null} owner
 * @property {string[]} tried         Everyone who has had this contact.
 * @property {number | null} ready    When the last question was answered.
 * @property {number | null} due      When it moves on to someone else.
 * @property {number | null} calledAt
 * @property {boolean} cold
 *
 * @typedef {{ at: number, phone: string, what: string, person?: string, minutes?: number }} Note
 * @typedef {{ contacts: Record<string, Contact>, lastTurn: Record<string, number>, log: Note[] }} State
 *
 * @typedef {{ type: 'message', at: number, phone: string, text: string }
 *         | { type: 'call', at: number, phone: string, person: string }
 *         | { type: 'time', at: number }} Happened
 * @typedef {{ to: 'customer' | 'person', phone: string, person?: string, say: string, data: Record<string, any> }} Message
 */

const DAY = 24 * 60 * 60_000
/** @type {Record<string, 'need' | 'city' | null>} */
const NEXT_QUESTION = { name: 'need', need: 'city', city: null }

/** @returns {State} */
export const start = () => ({ contacts: {}, lastTurn: {}, log: [] })

/**
 * @param {State} before @param {Happened} happened @param {Config} config
 * @returns {{ state: State, messages: Message[] }}
 */
export function step(before, happened, config) {
  const state = structuredClone(before), at = happened.at
  /** @type {Message[]} */
  const messages = []
  /** @param {string} phone @param {string} what @param {Partial<Note>} [more] */
  const note = (phone, what, more) => { state.log.push({ at, phone, what, ...more }) }
  /** @param {Contact} contact @param {string} say @param {Record<string, any>} [data] */
  const tellCustomer = (contact, say, data = {}) => { messages.push({ to: 'customer', phone: contact.phone, say, data: { ...data, name: contact.name.split(' ')[0] } }) }
  /** @param {Contact} contact @param {string} say @param {Record<string, any>} [data] */
  const tellOwner = (contact, say, data = {}) => { if (contact.owner) messages.push({ to: 'person', person: contact.owner, phone: contact.phone, say, data: { ...data, name: contact.name, need: contact.need, city: contact.city } }) }

  // The person in that city who has gone longest without a new contact and hasn't had this one.
  // If there is nobody left, the manager.
  /** @param {Contact} contact */
  const nextOwner = contact => {
    const turn = (/** @type {Person} */ p) => state.lastTurn[p.id] ?? 0
    const free = config.team.filter(p => p.id !== config.manager && !p.away && !contact.tried.includes(p.id) && p.cities.some(c => clean(contact.city).includes(clean(c))))
    return free.sort((a, b) => turn(a) - turn(b))[0]?.id ?? config.manager
  }

  // Every contact has one owner, and that owner has a deadline. The manager has none: there is nobody after them.
  /** @param {Contact} contact */
  const assign = contact => {
    const owner = nextOwner(contact)
    contact.owner = owner
    contact.tried.push(owner)
    contact.due = owner === config.manager ? null : addWorkingMinutes(at, config.minutesToCall, config.hours)
    state.lastTurn[owner] = at
    note(contact.phone, 'assigned', { person: owner })
    tellOwner(contact, 'newContact', { due: contact.due })
  }

  if (happened.type === 'message') {
    const contact = state.contacts[happened.phone]
    const text = happened.text.trim().replace(/\s+/g, ' ')

    if (!contact) {
      // First message. The same phone never becomes two contacts.
      const fresh = state.contacts[happened.phone] = { phone: happened.phone, name: '', need: '', city: '', asking: 'name', owner: null, tried: [], ready: null, due: null, calledAt: null, cold: false }
      note(fresh.phone, 'wrote')
      tellCustomer(fresh, 'askName')
    } else if (contact.asking) {
      // One question at a time. An empty or one-letter answer gets the same question again.
      if (text.length < 2) tellCustomer(contact, 'again', { asking: contact.asking })
      else {
        contact[contact.asking] = text
        contact.asking = NEXT_QUESTION[contact.asking]
        if (contact.asking) tellCustomer(contact, contact.asking === 'need' ? 'askNeed' : 'askCity')
        else {
          contact.ready = at
          assign(contact)
          tellCustomer(contact, 'done', { person: contact.owner, due: contact.due, minutes: config.minutesToCall, opens: isOpen(at, config.hours) ? null : nextOpening(at, config.hours), at })
        }
      }
    } else {
      // The questions are over. The owner hears about it, and the bot goes quiet once someone has called.
      if (!contact.calledAt) tellCustomer(contact, 'waiting', { person: contact.owner })
      tellOwner(contact, 'wroteAgain', { text })
    }
  }

  if (happened.type === 'call') {
    const contact = state.contacts[happened.phone]
    // Only the first call counts, and whoever makes it keeps the contact.
    if (contact?.ready && !contact.calledAt) {
      Object.assign(contact, { calledAt: at, owner: happened.person, due: null, cold: false })
      note(contact.phone, 'called', { person: happened.person, minutes: workingMinutes(contact.ready, at, config.hours) })
    }
  }

  if (happened.type === 'time') for (const contact of Object.values(state.contacts)) {
    if (!contact.ready || contact.calledAt || contact.cold) continue
    if (contact.due && contact.due <= at) {
      const late = contact.owner ?? undefined
      note(contact.phone, 'missed', { person: late })
      assign(contact)
      // Without this message two people could call the same customer.
      messages.push({ to: 'person', person: late, phone: contact.phone, say: 'moved', data: { name: contact.name, person: contact.owner, minutes: config.minutesToCall } })
    } else if (at - contact.ready >= config.daysToGiveUp * DAY) {
      contact.cold = true
      note(contact.phone, 'cold')
      tellOwner(contact, 'cold')
    }
  }

  return { state, messages }
}

/** Compares cities without accents or capitals: "north of QUITO" is still Quito. @param {string} text */
const clean = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/**
 * The number the whole thing exists for: how long people wait for the first call.
 * @param {State} state @param {Config} config
 */
export function report(state, config) {
  const ready = Object.values(state.contacts).filter(c => c.ready)
  const waits = ready.filter(c => c.calledAt).map(c => workingMinutes(/** @type {number} */ (c.ready), /** @type {number} */ (c.calledAt), config.hours)).sort((a, b) => a - b)
  const half = waits.length >> 1
  return {
    contacts: ready.length,
    called: waits.length,
    waiting: ready.length - waits.length,
    medianMinutes: waits.length ? (waits.length % 2 ? waits[half] : (waits[half - 1] + waits[half]) / 2) : null,
    missed: state.log.filter(n => n.what === 'missed').length,
  }
}
