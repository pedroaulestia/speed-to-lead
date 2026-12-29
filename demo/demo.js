// The demo page. It runs the same rules as the WhatsApp server, but here you decide how fast time goes by.

import config from '../team.js'
import { isOpen, nextOpening, wall, workingMinutes } from '../src/hours.js'
import { day, hour, write } from '../src/messages.js'
import { start, step } from '../src/rules.js'
import * as people from './people.js'
import { TEXTS } from './texts.js'

/** @param {string} id */
const $ = id => /** @type {HTMLElement} */ (document.getElementById(id))
const { hours } = config, MINUTE = 60_000, MARIA = 'maria', CODE = 'https://github.com/pedroaulestia/speed-to-lead/blob/main/src/rules.js'
const FIRST = Date.parse('2027-01-12T21:14:00-05:00') // a Tuesday
const WALLS = ['var(--pink)', 'var(--blue)', 'var(--green)', 'var(--cream)']
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const asked = new URLSearchParams(location.search).get('lang') ?? navigator.language.slice(0, 2)
/** @type {'en' | 'es'} */
const lang = asked === 'es' ? 'es' : 'en'
const t = TEXTS[lang]
/** @param {number} ms */
const wait = ms => new Promise(done => setTimeout(done, calm ? 0 : ms))
/** @param {string} id */
const person = id => config.team.find(p => p.id === id) ?? config.team[0]

let state = start(), now = FIRST, busy = false, told = 0
const maria = () => state.contacts[MARIA]

/** @param {any} happened */
function happen(happened) {
  const result = step(state, { ...happened, at: now }, config)
  state = result.state
  return result.messages
}

/* ---- What María does ---- */

/** @param {string} text @param {string} who */
function bubble(text, who) {
  const li = document.createElement('li')
  li.className = who
  if (who === 'dots') { li.className = 'bot dots'; li.innerHTML = '<i></i><i></i><i></i>' } else li.append(...(who === 'ring' ? [document.createElement('i')] : []), text)
  $('chat').append(li); $('chat').scrollTop = 1e6
  return li
}

/** @param {string} text */
async function mariaSays(text) {
  if (busy) return
  busy = true; draw()
  bubble(text, 'me')
  const answers = happen({ type: 'message', phone: MARIA, text }).filter(m => m.to === 'customer')
  for (const message of answers) {
    await wait(350)
    const dots = bubble('', 'dots')
    await wait(750)
    dots.remove(); bubble(write(message, config, lang), 'bot')
  }
  now += 20_000
  busy = false; draw()
}

/* ---- What time does ---- */

/** @param {number} target @param {number} ms */
async function moveTo(target, ms) {
  if (busy) return
  busy = true; draw()
  const from = now, began = performance.now()
  for (let k = 0; k < 1;) {
    await new Promise(requestAnimationFrame)
    k = calm ? 1 : Math.min(1, (performance.now() - began) / ms)
    const to = from + (target - from) * (k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2)
    // A deadline inside the jump happens at its own minute, not at the end.
    for (let due; (due = maria()?.due) && due <= to;) { now = due; happen({ type: 'time' }); draw() }
    now = to; draw()
  }
  busy = false; draw()
}

function call() {
  const owner = maria().owner
  if (busy || !owner) return
  happen({ type: 'call', phone: MARIA, person: owner })
  bubble(t.calling(person(owner).name), 'ring'); draw()
}

function again() {
  state = start(); now = FIRST; told = 0
  $('chat').textContent = $('story').textContent = ''
  draw()
  scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
}

/* ---- Drawing ---- */

/** The sky, hour by hour. */
const SKY = /** @type {[number, string, string][]} */ ([[0, '#220c2b', '#321540'], [5, '#220c2b', '#321540'], [6, '#6a2a55', '#a93f4e'], [7, '#d9566a', '#ff7a3c'], [8, '#ff9d6b', '#ff7a2e'], [9, '#ffca4f', '#ff8d3c'], [17, '#ffca4f', '#ff8d3c'], [18, '#ff9d6b', '#ff7a2e'], [18.7, '#d9566a', '#ff7a3c'], [19.4, '#6a2a55', '#a93f4e'], [20.4, '#220c2b', '#321540'], [24, '#220c2b', '#321540']])
/** @param {string} a @param {string} b @param {number} k */
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')

function drawSky() {
  const at = wall(now, hours.timeZone).minutes / 60, i = SKY.findIndex(s => s[0] > at), [h0, s0, b0] = SKY[i - 1], [h1, s1, b1] = SKY[i], k = (at - h0) / (h1 - h0)
  const root = document.documentElement.style, dark = at < 6.4 || at > 18.9
  root.setProperty('--sky', mix(s0, s1, k)); root.setProperty('--ball', mix(b0, b1, k)); root.setProperty('--ink', dark ? 'var(--cream)' : 'var(--plum)')
  root.setProperty('--dark', dark ? '#321540' : '#4a2157'); root.setProperty('--stripe', dark ? '#2b1137' : '#3d1a49')
  // It rises at six, sets at six and does the same trip again, unlit, during the night.
  const turn = Math.PI * (((at + 18) % 12) / 12), { left, width } = $('clock').getBoundingClientRect()
  $('ball').style.transform = `translate(${left + width * (.5 - .46 * Math.cos(turn))}px, ${innerHeight * (.58 - .46 * Math.sin(turn))}px)`
}

function drawClock() {
  const text = hour(now, config, lang), [time, half] = text.split(' ')
  if ($('clock').dataset.text === text) return
  $('clock').dataset.text = text
  $('clock').innerHTML = [...time].map(c => `<span class="${c === ':' ? '' : 'digit'}">${c}</span>`).join('') + (half ? `<small>${half}</small>` : '')
}

/** @param {any} note @param {number} i */
function tell(note, i) {
  const contact = maria(), first = !state.log.slice(0, i).some(n => n.what === 'assigned'), who = note.person ? person(note.person).name : person(contact.owner ?? '').name
  const city = person(note.person ?? '').cities[0] ?? contact.city, manager = note.person === config.manager
  const what = note.what === 'assigned' ? (first ? (manager ? 'nobody' : 'turn') : manager ? 'last' : 'next') : note.what
  return /** @type {any} */ (t.story)[what]({ who, city, minutes: note.minutes, others: config.team.filter(p => p.cities.includes(city)).length > 1, night: contact.ready && note.at - contact.ready > (note.minutes + 1) * MINUTE })
}

let shown = ''
function draw() {
  const contact = maria(), open = isOpen(now, hours), opening = nextOpening(now, hours)
  drawClock(); drawSky()
  $('left')?.setAttribute('stroke-dasharray', `${contact?.calledAt ? 100 : contact?.due ? Math.min(100, workingMinutes(now, contact.due, hours) / config.minutesToCall * 100) : 0} 100`)

  // The rest only changes when something happens.
  const weekday = new Intl.DateTimeFormat(lang, { timeZone: hours.timeZone, weekday: 'long' }).format(now)
  const key = JSON.stringify([open, busy, weekday, contact, state.log.length])
  if (key === shown) return
  shown = key

  $('now').textContent = `${weekday[0].toUpperCase()}${weekday.slice(1)}. ${open ? t.open : t.closed(day(opening, now, config, lang), hour(opening, config, lang))}`
  for (const p of config.team) { $('w-' + p.id).classList.toggle('awake', open); $('w-' + p.id).classList.toggle('owner', contact?.owner === p.id) }

  for (; told < state.log.length; told++) {
    const li = document.createElement('li'), time = document.createElement('time')
    time.textContent = hour(state.log[told].at, config, lang)
    li.append(time, tell(state.log[told], told)); $('story').append(li); $('story').scrollTop = 1e6
  }

  if (!busy || !contact?.ready) document.body.classList.toggle('assigned', Boolean(contact?.ready))
  const left = $('left')
  if (left) left.style.stroke = contact?.calledAt ? 'var(--green)' : ''
  place()
  drawControls(open, opening)
}

/** @param {boolean} open @param {number} opening */
function drawControls(open, opening) {
  const contact = maria()
  /** @param {string} text @param {() => void} what @param {string} [style] */
  const button = (text, what, style = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.className = style; b.disabled = busy; b.onclick = what; return b }
  /** @type {HTMLElement[]} */
  let buttons = []
  if (contact?.calledAt) {
    const link = document.createElement('a'); link.href = CODE; link.textContent = t.code
    buttons = [button(t.again, again, 'main'), link]
  } else if (contact?.ready) buttons = open
    ? [button(t.call(person(contact.owner ?? '').name), call, 'main'), button(t.minutes, () => moveTo(now + 10 * MINUTE, 1300))]
    : [button(t.morning(hour(opening, config, lang)), () => moveTo(opening, 3200), 'main')]
  $('controls').replaceChildren(...buttons)

  const ideas = !contact ? t.ideas.start : contact.asking ? t.ideas[contact.asking] : t.ideas.after
  $('ideas').replaceChildren(...(busy ? [] : ideas.map(text => button(text, () => mariaSays(text)))))
  $('answer').hidden = Boolean(contact?.calledAt)
  $('chat').scrollTop = 1e6
}

/** Puts María on the window of whoever has her. */
function place() {
  const owner = maria()?.owner, target = owner ? $('w-' + owner).firstElementChild : $('top').firstElementChild
  const box = /** @type {Element} */ (target).getBoundingClientRect()
  const x = owner ? box.right - (innerWidth <= 900 ? 8 : 4) : box.left + box.width / 2, y = owner ? box.top + 4 : box.top + box.height / 2
  $('contact').classList.toggle('here', Boolean(owner))
  $('contact').style.transform = `translate(${x + scrollX}px, ${y + scrollY}px)`
}

/* ---- Start ---- */

document.documentElement.lang = lang
document.title = t.title.split(/[.?] /)[0]
$('title').textContent = t.title
$('you').textContent = t.you
$('language').textContent = t.other
$('language').setAttribute('href', lang === 'en' ? '?lang=es' : '?lang=en')
$('windows').innerHTML = config.team.map((p, i) => `<li id="w-${p.id}" style="--wall:${WALLS[i % 4]};--late:${i * 110}ms"><span class="window"><svg viewBox="0 0 100 130" aria-hidden="true">${/** @type {any} */ (people)[p.id] ?? people.ana}</svg></span><b>${p.name}</b>${p.id === config.manager ? t.manager : p.cities.join(', ')}</li>`).join('')
const face = `<circle cx="50" cy="50" r="50" fill="#ff8db5"/><g clip-path="url(#round)">${people.maria}</g>`
$('top').firstElementChild?.insertAdjacentHTML('beforeend', `<clipPath id="round"><circle cx="50" cy="50" r="50"/></clipPath>${face}`)
$('contact').innerHTML = `<svg viewBox="-12 -12 124 124"><circle cx="50" cy="50" r="62" fill="#2a0f35"/>${face.replaceAll('id="maria', 'id="mini')}<circle id="left" cx="50" cy="50" r="56" fill="none" stroke="#ff5a1f" stroke-width="9" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 50 50)"/></svg>`
const input = /** @type {HTMLInputElement} */ ($('text'))
input.placeholder = t.write; input.setAttribute('aria-label', t.write)
$('answer').querySelector('[type=submit]')?.append(t.send)
$('answer').addEventListener('submit', event => { event.preventDefault(); const text = input.value.trim(); if (text && !busy) { input.value = ''; mariaSays(text) } })
addEventListener('resize', () => { drawSky(); place() })
new ResizeObserver(() => { $('chat').scrollTop = 1e6; place() }).observe($('chat'))
document.fonts.ready.then(() => { drawSky(); place() })
draw()
