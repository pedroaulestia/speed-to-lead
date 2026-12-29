import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { appendFileSync, mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.js'
import config from '../team.js'

const MARIA = '12025550111', ANA = '12025550101', LUIS = '12025550102', SECRET = 'app secret'
const listen = server => new Promise(ok => server.listen(0, () => ok(server.address().port)))

/** The server, talking to a WhatsApp that only exists in this test. */
async function setup(t, { file = join(mkdtempSync(join(tmpdir(), 'speed-')), 'happened.jsonl'), failures = 0, ...more } = {}) {
  const sent = [], clock = { at: Date.parse('2027-01-12T21:14:00-05:00') }
  let asked = 0
  const whatsapp = createServer(async (request, response) => {
    let body = ''; for await (const piece of request) body += piece
    if (asked++ < failures) return response.writeHead(503).end('busy')
    sent.push({ path: request.url, token: request.headers.authorization, ...JSON.parse(body) }); response.end('{}')
  })
  const url = `http://localhost:${await listen(whatsapp)}`
  const app = createApp({ config, secrets: { verifyToken: 'a word', appSecret: SECRET }, account: { url, token: 'token', phoneNumberId: '42', wait: async () => {} }, file, now: () => clock.at, ...more })
  const address = `http://localhost:${await listen(app.server)}/webhook`
  t.after(() => { app.server.close(); whatsapp.close(); app.server.closeAllConnections(); whatsapp.closeAllConnections() })
  let id = 0
  const post = (payload, signature) => { const body = JSON.stringify(payload); return fetch(address, { method: 'POST', body, headers: { 'x-hub-signature-256': signature ?? 'sha256=' + createHmac('sha256', SECRET).update(body).digest('hex') } }) }
  const says = async (from, body, more = {}) => {
    const answer = await post({ entry: [{ changes: [{ value: { messages: [{ id: `m${++id}`, from, type: 'text', text: { body }, ...more }] } }] }] })
    await app.settled(); return answer.status
  }
  return { app, sent, clock, file, address, post, says, texts: to => sent.filter(m => m.to === to).map(m => m.text?.body) }
}

test('Meta can check that the address is ours', async t => {
  const { address } = await setup(t), ask = word => fetch(`${address}?hub.mode=subscribe&hub.verify_token=${word}&hub.challenge=1234`)
  const good = await ask('a%20word')
  assert.deepEqual([good.status, await good.text()], [200, '1234'])
  assert.equal((await ask('another')).status, 403)
})

test('a request without Meta’s signature is ignored', async t => {
  const { post, app } = await setup(t), fake = { entry: [{ changes: [{ value: { messages: [{ id: 'x', from: MARIA, type: 'text', text: { body: 'Hi' } }] } }] }] }
  assert.equal((await post(fake, 'sha256=0000')).status, 401)
  assert.equal((await post(fake, '')).status, 401)
  assert.deepEqual(app.state.contacts, {})
})

test('from the first message to the call, over WhatsApp', async t => {
  const { says, texts, app, clock, sent } = await setup(t)
  for (const text of ['Hi! I saw your ad', 'María Torres', 'Solar panels for my house', 'Quito']) assert.equal(await says(MARIA, text), 200)
  assert.equal(texts(MARIA).at(-1), 'Thanks, María. We open tomorrow at 9:00 am, and Ana will call you before 9:30 am.')
  assert.match(texts(ANA)[0], /^New contact: María Torres/)
  assert.deepEqual([sent[0].path, sent[0].token, sent[0].messaging_product], ['/42/messages', 'Bearer token', 'whatsapp'])

  clock.at = Date.parse('2027-01-13T09:12:00-05:00')
  await says(ANA, 'Done')
  assert.equal(app.state.contacts[MARIA].calledAt, clock.at)
})

test('the same message twice is one message', async t => {
  const { says, texts } = await setup(t)
  await says(MARIA, 'Hi', { id: 'same' }); await says(MARIA, 'Hi', { id: 'same' })
  assert.equal(texts(MARIA).length, 1)
})

test('receipts and reactions are not messages, and a voice note gets the question again', async t => {
  const { post, says, texts, app } = await setup(t)
  assert.equal((await post({ entry: [{ changes: [{ value: { statuses: [{ status: 'read' }] } }] }] })).status, 200)
  await says(MARIA, 'Hi'); await says(MARIA, '', { type: 'reaction', text: undefined }); await says(MARIA, '', { type: 'audio', text: undefined })
  await app.settled()
  assert.deepEqual(texts(MARIA), ['Hi! Thanks for writing. What’s your name?', 'Sorry, what’s your name?'])
})

test('nobody called: the contact moves on by itself, and the file gets one line', async t => {
  const { says, texts, app, clock, file } = await setup(t)
  for (const text of ['Hi', 'María Torres', 'Solar panels', 'Quito']) await says(MARIA, text)
  const lines = () => readFileSync(file, 'utf8').trim().split('\n').length, before = lines()
  clock.at = Date.parse('2027-01-13T09:29:00-05:00'); app.tick(); app.tick()
  assert.equal(lines(), before)
  clock.at += 60_000; app.tick(); app.tick(); await app.settled()
  assert.equal(lines(), before + 1)
  assert.match(texts(LUIS)[0], /^New contact: María Torres/)
})

test('“done María” marks María, even if she isn’t the oldest', async t => {
  const { says, app } = await setup(t)
  for (const [phone, name] of [['1', 'Pablo Ruiz'], ['2', 'Carla Paz'], [MARIA, 'María Torres']]) for (const text of ['Hi', name, 'Solar panels', 'Quito']) await says(phone, text)
  await says(ANA, 'done maría')
  assert.deepEqual(['1', MARIA].map(p => app.state.contacts[p].calledAt !== null), [false, true])
})

test('after a restart it knows everything it knew, even with half a line at the end', async t => {
  const first = await setup(t)
  for (const text of ['Hi', 'María Torres', 'Solar panels', 'Quito']) await first.says(MARIA, text)
  appendFileSync(first.file, '{"type":"mess')
  const second = await setup(t, { file: first.file })
  assert.deepEqual(second.app.state, first.app.state)
  assert.equal(second.sent.length, 0) // replaying doesn't write to anyone again
  await second.says(MARIA, 'Hello?', { id: 'new' })
  assert.deepEqual((await setup(t, { file: first.file })).app.state, second.app.state)
})

test('if WhatsApp is busy it tries again, up to three times', async t => {
  const patient = await setup(t, { failures: 2 })
  await patient.says(MARIA, 'Hi')
  assert.equal(patient.texts(MARIA).length, 1)
})

test('messages to the team can use an approved template', async t => {
  const { says, sent } = await setup(t, { template: 'team_notice' })
  for (const text of ['Hi', 'María Torres', 'Solar panels', 'Quito']) await says(MARIA, text)
  const toAna = sent.find(m => m.to === ANA)
  assert.equal(toAna.template.name, 'team_notice')
  assert.match(toAna.template.components[0].parameters[0].text, /^New contact: María Torres/)
  assert.equal(sent.find(m => m.to === MARIA).type, 'text')
})
