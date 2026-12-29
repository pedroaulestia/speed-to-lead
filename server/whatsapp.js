// Everything that is specific to WhatsApp: checking who is calling, reading a message and sending one.

import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Meta signs every request with the app secret. Without this check, anyone who finds the address could invent customers.
 * @param {Buffer} body @param {string | undefined} signature @param {string} secret
 */
export function isGenuine(body, signature, secret) {
  const expected = Buffer.from('sha256=' + createHmac('sha256', secret).update(body).digest('hex')), received = Buffer.from(signature ?? '')
  return expected.length === received.length && timingSafeEqual(expected, received)
}

/**
 * The messages inside a request. Delivery receipts and reactions are left out.
 * A photo or a voice note arrives as an empty text, so the bot asks again.
 * @param {any} payload @returns {{ id: string, phone: string, text: string }[]}
 */
export function read(payload) {
  const found = []
  for (const entry of payload?.entry ?? []) for (const change of entry.changes ?? []) for (const m of change.value?.messages ?? []) {
    if (m.type === 'reaction' || m.type === 'system') continue
    found.push({ id: m.id, phone: m.from, text: m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? '' })
  }
  return found
}

/**
 * Sends one message, and tries twice more if WhatsApp is busy or the network fails.
 * WhatsApp only lets a business write first with an approved template, so the messages to the team can use one.
 * @param {{ to: string, text: string, template?: string, lang?: string }} message
 * @param {{ url: string, token: string, phoneNumberId: string, wait?: (tries: number) => Promise<unknown> }} account
 */
export async function send({ to, text, template, lang = 'en' }, { url, token, phoneNumberId, wait = tries => new Promise(ok => setTimeout(ok, 1000 * 4 ** tries)) }) {
  const content = template
    ? { type: 'template', template: { name: template, language: { code: lang }, components: [{ type: 'body', parameters: [{ type: 'text', text }] }] } }
    : { type: 'text', text: { body: text } }
  for (let tries = 0; ; tries++) {
    const answer = await fetch(`${url}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, ...content }),
    }).catch(error => ({ ok: false, status: 0, text: async () => String(error) }))
    if (answer.ok) return
    const canRetry = answer.status === 0 || answer.status === 429 || answer.status >= 500
    if (!canRetry || tries === 2) throw new Error(`WhatsApp answered ${answer.status}: ${(await answer.text()).slice(0, 200)}`)
    await wait(tries)
  }
}
