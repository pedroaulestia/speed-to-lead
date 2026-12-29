import test from 'node:test'
import assert from 'node:assert/strict'
import { addWorkingMinutes, isOpen, nextOpening, workingMinutes } from '../src/hours.js'
import config from '../team.js'

// Quito is five hours behind UTC all year.
const quito = text => Date.parse(text.replace(' ', 'T') + ':00-05:00')

const { hours } = config
const at = (from, minutes) => new Date(addWorkingMinutes(quito(from), minutes, hours)).toISOString()
const is = text => new Date(quito(text)).toISOString()

test('the office is open from 9:00 until just before 18:00, Monday to Friday', () => {
  assert.equal(isOpen(quito('2027-01-12 08:59'), hours), false)
  assert.equal(isOpen(quito('2027-01-12 09:00'), hours), true)
  assert.equal(isOpen(quito('2027-01-12 17:59'), hours), true)
  assert.equal(isOpen(quito('2027-01-12 18:00'), hours), false)
  assert.equal(isOpen(quito('2027-01-16 11:00'), hours), false) // Saturday
})

test('thirty minutes added at 9:14 pm end at 9:30 the next morning', () => assert.equal(at('2027-01-12 21:14', 30), is('2027-01-13 09:30')))
test('during the day, thirty minutes are thirty minutes', () => assert.equal(at('2027-01-12 10:05', 30), is('2027-01-12 10:35')))
test('what does not fit before closing time continues the next day', () => assert.equal(at('2027-01-12 17:50', 30), is('2027-01-13 09:20')))
test('Friday evening continues on Monday', () => assert.equal(at('2027-01-15 17:45', 30), is('2027-01-18 09:15')))
test('before opening time, the same day counts', () => assert.equal(at('2027-01-12 06:30', 30), is('2027-01-12 09:30')))

test('nights and weekends are not part of the wait', () => {
  assert.equal(workingMinutes(quito('2027-01-12 21:14'), quito('2027-01-13 09:12'), hours), 12)
  assert.equal(workingMinutes(quito('2027-01-15 17:50'), quito('2027-01-18 09:05'), hours), 15)
  assert.equal(workingMinutes(quito('2027-01-12 19:00'), quito('2027-01-12 23:00'), hours), 0)
})

test('nine in the morning is still nine when the clocks change', () => {
  const newYork = { ...hours, timeZone: 'America/New_York', days: [1, 2, 3, 4, 5, 6, 7] }
  // In 2027 New York moves to summer time on March 14, at two in the morning.
  assert.equal(new Date(nextOpening(Date.parse('2027-03-13T23:00:00-05:00'), newYork)).toISOString(), new Date('2027-03-14T09:00:00-04:00').toISOString())
  // And goes back on November 7.
  assert.equal(new Date(nextOpening(Date.parse('2027-11-06T23:00:00-04:00'), newYork)).toISOString(), new Date('2027-11-07T09:00:00-05:00').toISOString())
})

test('an office without working days is an error, not an endless wait', () => assert.throws(() => nextOpening(0, { ...hours, days: [] }), /working day/))
