// Every sentence the bot can say, in English and Spanish. The rules only name the message; the words live here.

import { wall } from './hours.js'

/** @typedef {import('./rules.js').Message} Message @typedef {import('./rules.js').Config} Config @typedef {'en' | 'es'} Language */

/** "9:30 am" in English, "9:30" in Spanish. @param {number} at @param {Config} config @param {Language} lang */
export function hour(at, config, lang) {
  const { minutes } = wall(at, config.hours.timeZone), h = Math.floor(minutes / 60), m = String(minutes % 60).padStart(2, '0')
  return lang === 'en' ? `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}` : `${h}:${m}`
}

/**
 * "today", "tomorrow" or "on Monday", seen from the moment when the customer writes.
 * @param {number} at @param {number} from @param {Config} config @param {Language} lang
 */
export function day(at, from, config, lang) {
  const a = wall(from, config.hours.timeZone), b = wall(at, config.hours.timeZone)
  const days = Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000)
  if (days < 2) return lang === 'en' ? ['today', 'tomorrow'][days] : ['hoy', 'mañana'][days]
  const name = new Intl.DateTimeFormat(lang, { timeZone: config.hours.timeZone, weekday: 'long' }).format(at)
  return lang === 'en' ? `on ${name}` : `el ${name}`
}

/** @type {Record<Language, Record<string, (d: Record<string, any>, t: { hour: (at: number) => string, day: (at: number) => string, who: (id: string) => string }) => string>>} */
const WORDS = {
  en: {
    askName: () => 'Hi! Thanks for writing. What’s your name?',
    askNeed: d => `Nice to meet you, ${d.name}. What do you need?`,
    askCity: () => 'Got it. Which city is it for?',
    again: d => ({ name: 'Sorry, what’s your name?', need: 'Sorry, what do you need?', city: 'Sorry, which city is it for?' })[/** @type {'name' | 'need' | 'city'} */ (d.asking)],
    done: (d, t) => !d.due ? `Thanks, ${d.name}. ${t.who(d.person)} has your details and will call you.`
      : !d.opens ? `Thanks, ${d.name}. ${t.who(d.person)} will call you in the next ${d.minutes} minutes.`
      : `Thanks, ${d.name}. We open ${t.day(d.opens)} at ${t.hour(d.opens)}, and ${t.who(d.person)} will call you before ${t.hour(d.due)}.`,
    waiting: (d, t) => `I’ll pass this on to ${t.who(d.person)}, who will call you.`,
    newContact: (d, t) => `New contact: ${d.name}, ${d.city}. “${d.need}”. ${d.due ? `Call before ${t.hour(d.due)}. ` : ''}Answer “done” when you’ve called.`,
    wroteAgain: d => `${d.name} wrote again: “${d.text}”`,
    moved: (d, t) => `${d.name} is with ${t.who(d.person)} now, because the ${d.minutes} minutes ran out.`,
    cold: d => `${d.name} has been waiting for a call for days. Worth a personal message.`,
  },
  es: {
    askName: () => '¡Hola! Gracias por escribir. ¿Cómo te llamas?',
    askNeed: d => `Mucho gusto, ${d.name}. ¿Qué necesitas?`,
    askCity: () => 'Anotado. ¿Para qué ciudad es?',
    again: d => ({ name: 'Perdón, ¿cómo te llamas?', need: 'Perdón, ¿qué necesitas?', city: 'Perdón, ¿para qué ciudad es?' })[/** @type {'name' | 'need' | 'city'} */ (d.asking)],
    done: (d, t) => !d.due ? `Gracias, ${d.name}. ${t.who(d.person)} ya tiene tus datos y te va a llamar.`
      : !d.opens ? `Gracias, ${d.name}. ${t.who(d.person)} te llama en los próximos ${d.minutes} minutos.`
      : `Gracias, ${d.name}. Abrimos ${t.day(d.opens)} a las ${t.hour(d.opens)} y ${t.who(d.person)} te llama antes de las ${t.hour(d.due)}.`,
    waiting: (d, t) => `Se lo paso también a ${t.who(d.person)}, que te va a llamar.`,
    newContact: (d, t) => `Contacto nuevo: ${d.name}, ${d.city}. «${d.need}». ${d.due ? `Llama antes de las ${t.hour(d.due)}. ` : ''}Responde «listo» cuando hayas llamado.`,
    wroteAgain: d => `${d.name} volvió a escribir: «${d.text}»`,
    moved: (d, t) => `${d.name} está ahora con ${t.who(d.person)}, porque pasaron los ${d.minutes} minutos.`,
    cold: d => `${d.name} lleva días esperando una llamada. Vale la pena un mensaje personal.`,
  },
}

/** @param {Message} message @param {Config} config @param {Language} lang */
export function write(message, config, lang) {
  return WORDS[lang][message.say](message.data, {
    hour: at => hour(at, config, lang),
    day: at => day(at, message.data.at, config, lang),
    who: id => config.team.find(p => p.id === id)?.name ?? id,
  })
}
