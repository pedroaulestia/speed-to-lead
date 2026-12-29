// The words of the demo page. What the bot says to María is in src/messages.js.

/** @typedef {'en' | 'es'} Language */
export const TEXTS = {
  en: {
    other: 'Español',
    title: 'María writes at 9:14 pm. Who calls her?',
    you: 'You’re María. Your answers go to the bot of a company that installs solar panels.',
    write: 'Write your own answer', send: 'Send',
    ideas: { start: ['Hi! I saw your ad'], name: ['María Torres'], need: ['Solar panels for my house', 'A price, please'], city: ['Quito', 'Guayaquil', 'Loja'], after: ['Are you there?'] },
    manager: 'Manager',
    open: 'The office is open.', closed: (/** @type {string} */ day, /** @type {string} */ hour) => `The office is closed. It opens ${day} at ${hour}.`,
    morning: (/** @type {string} */ hour) => `Go to ${hour}`, minutes: 'Let 10 minutes pass', call: (/** @type {string} */ who) => `${who} calls María`, again: 'Start again', code: 'Read the rules',
    calling: (/** @type {string} */ who) => `${who} is calling you`,
    story: {
      wrote: () => 'María writes.',
      turn: (/** @type {any} */ d) => `${d.who} gets María. ${d.city} is ${d.who}’s city${d.others ? ' and it’s ' + d.who + '’s turn' : ''}.`,
      next: (/** @type {any} */ d) => `Now it’s ${d.who}’s turn.`,
      nobody: (/** @type {any} */ d) => `Nobody covers ${d.city}, so ${d.who}, the manager, gets María.`,
      last: (/** @type {any} */ d) => `Everyone in ${d.city} had a turn. ${d.who}, the manager, gets María.`,
      missed: (/** @type {any} */ d) => `${d.who} didn’t call in 30 minutes.`,
      called: (/** @type {any} */ d) => `${d.who} calls. María waited ${d.minutes} ${d.minutes === 1 ? 'minute' : 'minutes'} of office time${d.night ? ', and the night didn’t count' : ''}.`,
      cold: (/** @type {any} */ d) => `A week without a call. ${d.who} gets a reminder.`,
    },
  },
  es: {
    other: 'English',
    title: 'María escribe a las 21:14. ¿Quién la llama?',
    you: 'Eres María. Le contestas al robot de una empresa que instala paneles solares.',
    write: 'Escribe tu respuesta', send: 'Enviar',
    ideas: { start: ['¡Hola! Vi su anuncio'], name: ['María Torres'], need: ['Paneles solares para mi casa', 'Un precio, por favor'], city: ['Quito', 'Guayaquil', 'Loja'], after: ['¿Siguen ahí?'] },
    manager: 'Jefa',
    open: 'La oficina está abierta.', closed: (/** @type {string} */ day, /** @type {string} */ hour) => `La oficina está cerrada. Abre ${day} a las ${hour}.`,
    morning: (/** @type {string} */ hour) => `Ir a las ${hour}`, minutes: 'Dejar pasar 10 minutos', call: (/** @type {string} */ who) => `${who} llama a María`, again: 'Empezar de nuevo', code: 'Leer las reglas',
    calling: (/** @type {string} */ who) => `${who} te está llamando`,
    story: {
      wrote: () => 'María escribe.',
      turn: (/** @type {any} */ d) => `María queda con ${d.who}. ${d.city} es su ciudad${d.others ? ' y es su turno' : ''}.`,
      next: (/** @type {any} */ d) => `Ahora es el turno de ${d.who}.`,
      nobody: (/** @type {any} */ d) => `Nadie atiende ${d.city}, así que María queda con ${d.who}, la jefa.`,
      last: (/** @type {any} */ d) => `Ya tuvieron su turno todos en ${d.city}. María queda con ${d.who}, la jefa.`,
      missed: (/** @type {any} */ d) => `${d.who} no llamó en 30 minutos.`,
      called: (/** @type {any} */ d) => `${d.who} llama. María esperó ${d.minutes} ${d.minutes === 1 ? 'minuto' : 'minutos'} de oficina${d.night ? '; la noche no cuenta' : ''}.`,
      cold: (/** @type {any} */ d) => `Una semana sin llamada. Le llega un aviso a ${d.who}.`,
    },
  },
}
