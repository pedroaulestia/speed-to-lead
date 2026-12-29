// Working hours. A moment is always a number of milliseconds, the one Date.now() gives,
// so nothing depends on the time zone of the computer that runs this.

/**
 * @typedef {object} Hours
 * @property {string} timeZone  For example "America/Guayaquil".
 * @property {number[]} days    1 is Monday and 7 is Sunday.
 * @property {string} from      "09:00"
 * @property {string} to        "18:00"
 */

const MINUTE = 60_000
/** @param {string} time */
const toMinutes = time => { const [h, m] = time.split(':').map(Number); return h * 60 + m }

/** @type {Map<string, Intl.DateTimeFormat>} */
const formats = new Map()
/**
 * What the clock on the wall shows at that moment, as if that time were UTC.
 * @param {number} at @param {string} timeZone
 */
function shown(at, timeZone) {
  let format = formats.get(timeZone)
  if (!format) formats.set(timeZone, format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }))
  const p = Object.fromEntries(format.formatToParts(at).map(x => [x.type, Number(x.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
}

/**
 * The day, the weekday and the minute of the day in that time zone.
 * @param {number} at @param {string} timeZone
 */
export function wall(at, timeZone) {
  const d = new Date(shown(at, timeZone))
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() || 7, minutes: d.getUTCHours() * 60 + d.getUTCMinutes() }
}

/**
 * The moment when the clock on the wall will show that day and that minute.
 * The second pass is for the days when clocks go forward or back.
 * @param {{ year: number, month: number, day: number }} date @param {number} minutes @param {string} timeZone
 */
function moment({ year, month, day }, minutes, timeZone) {
  const wanted = Date.UTC(year, month - 1, day, 0, minutes)
  let at = wanted
  for (let i = 0; i < 2; i++) at += wanted - shown(at, timeZone)
  return at
}

/** @param {number} at @param {Hours} hours */
export function isOpen(at, hours) {
  const now = wall(at, hours.timeZone)
  return hours.days.includes(now.weekday) && now.minutes >= toMinutes(hours.from) && now.minutes < toMinutes(hours.to)
}

/**
 * That same moment if the office is open. If not, the next time it opens.
 * @param {number} at @param {Hours} hours
 */
export function nextOpening(at, hours) {
  if (!hours.days.length) throw new Error('The office needs at least one working day')
  if (isOpen(at, hours)) return at
  const today = wall(at, hours.timeZone)
  for (let i = 0; ; i++) {
    const opening = moment({ ...today, day: today.day + i }, toMinutes(hours.from), hours.timeZone)
    if (opening >= at && hours.days.includes(wall(opening, hours.timeZone).weekday)) return opening
  }
}

/** @param {number} at @param {Hours} hours */
const closing = (at, hours) => moment(wall(at, hours.timeZone), toMinutes(hours.to), hours.timeZone)

/**
 * Adds minutes that only count while the office is open.
 * Thirty minutes added at 9:14 pm end at 9:30 the next working morning.
 * @param {number} at @param {number} minutes @param {Hours} hours
 */
export function addWorkingMinutes(at, minutes, hours) {
  let left = minutes * MINUTE, now = nextOpening(at, hours)
  for (;;) {
    const end = closing(now, hours)
    if (now + left <= end) return now + left
    left -= end - now
    now = nextOpening(end, hours)
  }
}

/**
 * How many of the minutes between two moments fell inside working hours.
 * @param {number} from @param {number} to @param {Hours} hours
 */
export function workingMinutes(from, to, hours) {
  let total = 0
  for (let now = nextOpening(from, hours); now < to; now = nextOpening(closing(now, hours), hours)) total += Math.min(closing(now, hours), to) - now
  return Math.round(total / MINUTE)
}
