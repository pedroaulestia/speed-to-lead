// Connects the rules with WhatsApp. One process and one file, without a framework or a database.
//
// The file keeps what happened, one line at a time. When the server starts, it runs those lines
// through the same rules and ends up exactly where it was.

import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { start, step } from '../src/rules.js'
import { write } from '../src/messages.js'
import { isGenuine, read, send } from './whatsapp.js'

/**
 * @param {object} o
 * @param {import('../src/rules.js').Config} o.config
 * @param {{ verifyToken: string, appSecret: string }} o.secrets
 * @param {Parameters<typeof send>[1]} o.account
 * @param {string} o.file
 * @param {'en' | 'es'} [o.lang]
 * @param {string} [o.template]  The approved template for messages to the team.
 * @param {() => number} [o.now]
 */
export function createApp({ config, secrets, account, file, lang = 'en', template, now = Date.now }) {
  let state = start()
  const seen = new Set()
  /** @type {Set<Promise<void>>} */
  const sending = new Set()

  /** @param {any} happened */
  const apply = happened => { if (happened.id) seen.add(happened.id); const result = step(state, happened, config); state = result.state; return result.messages }
  if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n')) {
    // A power cut can leave half a line. It's safe to skip: WhatsApp never got its answer and will send that message again.
    try { if (line) apply(JSON.parse(line)) } catch { console.warn('Skipped a line that was cut in half') }
  }
  if (existsSync(file) && !readFileSync(file, 'utf8').endsWith('\n')) appendFileSync(file, '\n')

  /** @param {any} happened */
  function happen(happened) {
    appendFileSync(file, JSON.stringify(happened) + '\n')
    for (const message of apply(happened)) {
      const person = config.team.find(p => p.id === message.person), to = message.to === 'customer' ? message.phone : person?.phone
      if (!to) continue
      const job = send({ to, text: write(message, config, lang), template: message.to === 'person' ? template : undefined, lang }, account).catch(error => console.error(error.message))
      sending.add(job); job.finally(() => sending.delete(job))
    }
  }

  /** @param {{ id: string, phone: string, text: string }} message */
  function receive({ id, phone, text }) {
    if (seen.has(id)) return // WhatsApp repeats a message until it gets an answer.
    const person = config.team.find(p => p.phone === phone)
    if (!person) return happen({ type: 'message', id, at: now(), phone, text })
    // Someone from the team. "done" marks their oldest contact as called, and "done María" marks María.
    const [, word, name] = /^\s*(done|listo)\b\s*(.*)$/i.exec(text) ?? []
    if (!word) return
    const theirs = Object.values(state.contacts).filter(c => c.owner === person.id && c.ready && !c.calledAt).sort((a, b) => Number(a.ready) - Number(b.ready))
    const contact = theirs.find(c => name && c.name.toLowerCase().startsWith(name.trim().toLowerCase())) ?? theirs[0]
    if (contact) happen({ type: 'call', id, at: now(), phone: contact.phone, person: person.id })
  }

  const server = createServer(async (request, response) => {
    /** @param {number} status @param {string} [text] */
    const answer = (status, text = '') => { response.writeHead(status, { 'content-type': 'text/plain' }).end(text) }
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (url.pathname !== '/webhook') return answer(404)

    // Meta asks once, when you connect the address.
    if (request.method === 'GET') {
      const ask = url.searchParams, known = ask.get('hub.mode') === 'subscribe' && ask.get('hub.verify_token') === secrets.verifyToken
      return known ? answer(200, ask.get('hub.challenge') ?? '') : answer(403)
    }
    if (request.method !== 'POST') return answer(405)

    const pieces = []; let size = 0
    for await (const piece of request) { size += piece.length; if (size > 1_000_000) return answer(413); pieces.push(piece) }
    const body = Buffer.concat(pieces)
    if (!isGenuine(body, String(request.headers['x-hub-signature-256'] ?? ''), secrets.appSecret)) return answer(401)

    try { for (const message of read(JSON.parse(body.toString()))) receive(message) } catch (error) { console.error(error); return answer(500) }
    answer(200)
  })

  return {
    server,
    get state() { return state },
    /** Moves the contacts nobody called. The file only gets a line when something changes. */
    tick() {
      const happened = { type: /** @type {const} */ ('time'), at: now() }
      if (step(state, happened, config).state.log.length > state.log.length) happen(happened)
    },
    /** Waits for the messages that are still going out. */
    settled: async () => { while (sending.size) await Promise.all(sending) },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env, missing = ['VERIFY_TOKEN', 'APP_SECRET', 'ACCESS_TOKEN', 'PHONE_NUMBER_ID'].filter(name => !env[name])
  if (missing.length) { console.error(`Missing in .env: ${missing.join(', ')}`); process.exit(1) }
  const { default: config } = await import('../team.js')
  const app = createApp({
    config,
    secrets: { verifyToken: String(env.VERIFY_TOKEN), appSecret: String(env.APP_SECRET) },
    account: { url: `https://graph.facebook.com/${env.GRAPH_VERSION || 'v26.0'}`, token: String(env.ACCESS_TOKEN), phoneNumberId: String(env.PHONE_NUMBER_ID) },
    file: env.FILE || 'happened.jsonl',
    lang: env.BOT_LANGUAGE === 'es' ? 'es' : 'en',
    template: env.TEAM_TEMPLATE || undefined,
  })
  app.server.listen(Number(env.PORT) || 3000, () => console.log(`Listening on port ${Number(env.PORT) || 3000}`))
  setInterval(app.tick, 30_000)
}
