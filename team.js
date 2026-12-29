// The team, the working hours and the deadline. Change this file to use your own.
// These people are invented, and their numbers are reserved for examples.

/** @type {import('./src/rules.js').Config} */
export default {
  team: [
    { id: 'ana', name: 'Ana', cities: ['Quito'], phone: '12025550101' },
    { id: 'luis', name: 'Luis', cities: ['Quito'], phone: '12025550102' },
    { id: 'sofia', name: 'Sofía', cities: ['Guayaquil'], phone: '12025550103' },
    { id: 'marta', name: 'Marta', cities: [], phone: '12025550104' },
  ],
  manager: 'marta',
  hours: { timeZone: 'America/Guayaquil', days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' },
  minutesToCall: 30,
  daysToGiveUp: 7,
}
