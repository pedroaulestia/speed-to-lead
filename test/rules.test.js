import test from 'node:test'
import assert from 'node:assert/strict'
import { report, start, step } from '../src/rules.js'
import { write } from '../src/messages.js'
import config from '../team.js'

const MARIA = '12025550111'
// Quito is five hours behind UTC all year.
const quito = text => Date.parse(text.replace(' ', 'T') + ':00-05:00')

/** Runs a story and remembers everything that was said. */
function story(setup = config) {
  let state = start()
  const said = []
  const run = happened => { const r = step(state, happened, setup); state = r.state; said.push(...r.messages); return r.messages.map(m => write(m, setup, 'en')) }
  return {
    said,
    get maria() { return state.contacts[MARIA] },
    get state() { return state },
    says: (when, text, phone = MARIA) => run({ type: 'message', at: quito(when), phone, text }),
    calls: (when, person, phone = MARIA) => run({ type: 'call', at: quito(when), phone, person }),
    itIs: when => run({ type: 'time', at: quito(when) }),
  }
}
/** Answers the three questions, one minute after another. */
function askedAll(s, when, city = 'Quito', phone = MARIA) {
  s.says(when, 'Hi', phone); s.says(when, 'María Torres', phone); s.says(when, 'Solar panels for my house', phone)
  return s.says(when, city, phone)
}

test('the bot asks three things, one at a time', () => {
  const s = story()
  assert.deepEqual(s.says('2027-01-12 21:14', 'Hi! I saw your ad'), ['Hi! Thanks for writing. What’s your name?'])
  assert.deepEqual(s.says('2027-01-12 21:14', '  María   Torres '), ['Nice to meet you, María. What do you need?'])
  assert.deepEqual(s.says('2027-01-12 21:15', 'Solar panels'), ['Got it. Which city is it for?'])
  assert.equal(s.maria.name, 'María Torres')
})

test('an empty answer gets the same question again', () => {
  const s = story()
  s.says('2027-01-12 10:00', 'Hi')
  assert.deepEqual(s.says('2027-01-12 10:01', ' '), ['Sorry, what’s your name?'])
  assert.equal(s.maria.asking, 'name')
})

test('at 9:14 pm María hears when she will be called, and by whom', () => {
  const s = story(), [toAna, toMaria] = askedAll(s, '2027-01-12 21:14')
  assert.equal(toMaria, 'Thanks, María. We open tomorrow at 9:00 am, and Ana will call you before 9:30 am.')
  assert.match(toAna, /^New contact: María Torres, Quito\. “Solar panels for my house”\. Call before 9:30 am\./)
})

test('on Friday night, tomorrow is Monday', () => {
  assert.match(askedAll(story(), '2027-01-15 21:14')[1], /We open on Monday at 9:00 am/)
})

test('during the day the promise is thirty minutes', () => {
  assert.equal(askedAll(story(), '2027-01-12 11:00')[1], 'Thanks, María. Ana will call you in the next 30 minutes.')
})

test('the same phone is always the same contact', () => {
  const s = story()
  askedAll(s, '2027-01-12 11:00')
  s.says('2027-01-12 11:05', 'Are you there?')
  assert.equal(Object.keys(s.state.contacts).length, 1)
})

test('contacts take turns between the people of that city', () => {
  const s = story()
  askedAll(s, '2027-01-12 10:00', 'Quito', '1'); askedAll(s, '2027-01-12 10:01', 'north of QUITO', '2'); askedAll(s, '2027-01-12 10:02', 'quito', '3')
  assert.deepEqual(['1', '2', '3'].map(p => s.state.contacts[p].owner), ['ana', 'luis', 'ana'])
})

test('someone who is away gets no contacts', () => {
  const s = story({ ...config, team: config.team.map(p => p.id === 'ana' ? { ...p, away: true } : p) })
  askedAll(s, '2027-01-12 10:00')
  assert.equal(s.maria.owner, 'luis')
})

test('a city nobody covers goes to the manager', () => {
  const s = story(), [, toMaria] = askedAll(s, '2027-01-12 10:00', 'Loja')
  assert.equal(s.maria.owner, 'marta')
  assert.equal(toMaria, 'Thanks, María. Marta has your details and will call you.')
})

test('if Ana doesn’t call in thirty minutes, Luis gets the contact and Ana hears about it', () => {
  const s = story()
  askedAll(s, '2027-01-12 21:14')
  assert.deepEqual(s.itIs('2027-01-13 09:29'), [])
  const [toLuis, toAna] = s.itIs('2027-01-13 09:30')
  assert.match(toLuis, /^New contact: María Torres/)
  assert.equal(toAna, 'María Torres is with Luis now, because the 30 minutes ran out.')
  assert.equal(s.maria.owner, 'luis')
})

test('after everyone in the city, the manager keeps it', () => {
  const s = story()
  askedAll(s, '2027-01-12 10:00')
  s.itIs('2027-01-12 10:30'); s.itIs('2027-01-12 11:00')
  assert.equal(s.maria.owner, 'marta')
  assert.deepEqual(s.itIs('2027-01-13 17:00'), [])
  assert.deepEqual(s.maria.tried, ['ana', 'luis', 'marta'])
})

test('a night without the server doesn’t burn everyone’s turn', () => {
  const s = story()
  askedAll(s, '2027-01-12 10:00')
  s.itIs('2027-01-12 16:00') // six hours late: only one turn is lost
  assert.equal(s.maria.owner, 'luis')
  assert.equal(s.maria.due, quito('2027-01-12 16:30'))
})

test('the first call stops the clock, and only the first one counts', () => {
  const s = story()
  askedAll(s, '2027-01-12 21:14')
  s.calls('2027-01-13 09:12', 'ana'); s.calls('2027-01-13 09:20', 'luis')
  assert.equal(s.maria.owner, 'ana')
  assert.deepEqual(s.itIs('2027-01-13 12:00'), [])
  assert.equal(s.state.log.at(-1).minutes, 12)
})

test('a call can’t be marked before the questions are answered', () => {
  const s = story()
  s.says('2027-01-12 10:00', 'Hi'); s.calls('2027-01-12 10:01', 'ana')
  assert.equal(s.maria.calledAt, null)
})

test('once a person has called, the bot goes quiet', () => {
  const s = story()
  askedAll(s, '2027-01-12 10:00')
  assert.deepEqual(s.says('2027-01-12 10:05', 'Do you work on Sundays?'), ['I’ll pass this on to Ana, who will call you.', 'María Torres wrote again: “Do you work on Sundays?”'])
  s.calls('2027-01-12 10:10', 'ana')
  assert.deepEqual(s.says('2027-01-12 10:40', 'Thank you!'), ['María Torres wrote again: “Thank you!”'])
})

test('after seven days without a call the manager gets one reminder', () => {
  const s = story()
  askedAll(s, '2027-01-12 10:00', 'Loja')
  assert.deepEqual(s.itIs('2027-01-19 09:59'), [])
  assert.deepEqual(s.itIs('2027-01-19 10:00'), ['María Torres has been waiting for a call for days. Worth a personal message.'])
  assert.deepEqual(s.itIs('2027-01-20 10:00'), [])
})

test('the report counts working minutes, not the night', () => {
  const s = story()
  askedAll(s, '2027-01-12 21:14', 'Quito', '1'); askedAll(s, '2027-01-12 21:20', 'Quito', '2'); askedAll(s, '2027-01-12 21:30', 'Quito', '3')
  s.calls('2027-01-13 09:04', 'ana', '1'); s.calls('2027-01-13 09:20', 'luis', '2')
  assert.deepEqual(report(s.state, config), { contacts: 3, called: 2, waiting: 1, medianMinutes: 12, missed: 0 })
})

test('the rules never change what they receive', () => {
  const before = Object.freeze(start())
  step(before, { type: 'message', at: 0, phone: MARIA, text: 'Hi' }, config)
  assert.deepEqual(before, start())
})

test('every message exists in both languages', () => {
  const s = story()
  askedAll(s, '2027-01-12 21:14'); s.says('2027-01-12 21:20', 'Hello?'); s.itIs('2027-01-13 09:30'); s.itIs('2027-01-20 10:00'); s.says('2027-01-12 21:14', 'Hi', '2'); s.says('2027-01-12 21:14', '', '2')
  s.itIs('2027-01-13 10:00'); s.itIs('2027-01-20 11:00')
  assert.deepEqual([...new Set(s.said.map(m => m.say))].sort(), ['again', 'askCity', 'askName', 'askNeed', 'cold', 'done', 'moved', 'newContact', 'waiting', 'wroteAgain'])
  for (const m of s.said) for (const lang of ['en', 'es']) { const text = write(m, config, lang); assert.ok(text.length > 10 && !/undefined|null|NaN|Invalid/.test(text), text) }
})
