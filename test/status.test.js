import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parts } from '../page/parts.js'
import { BARS, ago, bars, duration, firstNote, headline, lastCheck, past, readHistory, readIncidents, readNotes, rows, withIncidents } from '../page/status.js'

const now = Date.parse('2027-01-20T10:00:00Z')
const minutes = count => count * 60 * 1000
const days = count => count * 24 * 60 * minutes(1)
const slugs = parts.flatMap(part => Object.keys(part.checks))
const all = (status = 'up', since = now - days(200)) => Object.fromEntries(slugs.map(slug => [slug, { status, since }]))
const issue = changes => ({ number: 7, locked: true, title: '🛑 Assistants is down', created_at: '2027-01-20T09:00:00Z', closed_at: null,
  labels: [{ name: 'status' }, { name: 'assistants' }], ...changes })

test('reads a history file as Upptime writes it', () => {
  const file = 'url: https://shapehub.org/\nstatus: up\ncode: 200\nresponseTime: 62\nlastUpdated: 2027-01-20T03:36:39.508Z\nstartTime: 2026-12-23T07:54:39.000Z\n'
  assert.deepEqual(readHistory('shapehub', file), { status: 'up', since: Date.parse('2026-12-23T07:54:39Z') })
  assert.deepEqual(readHistory('shapehub', '404: Not Found'), { status: 'unknown', since: undefined })
  assert.equal(readHistory('shapehub', 'status: fine').status, 'unknown')
})

test('an error that takes long is down, not slow', () => {
  const read = (slug, code) => readHistory(slug, `status: degraded\ncode: ${code}\n`).status
  assert.deepEqual([read('data', 200), read('data', 503), read('data', 0), read('data', 401)], ['degraded', 'down', 'down', 'down'])
  assert.deepEqual([read('assistants', 401), read('assistants', 200)], ['degraded', 'down'])
  const slow = code => issue({ title: '⚠️ Assistants has degraded performance', body: `In x, Assistants experienced **degraded performance**:\n- HTTP code: ${code}\n- Response time: 6000 ms\n` })
  assert.deepEqual(readIncidents([slow(503), slow(401)], slugs).map(incident => incident.status), ['down', 'degraded'])
})

test('does not say that everything works when the incidents did not load', () => {
  assert.deepEqual(headline(parts, all(), now - minutes(7), now, false),
    { tone: 'unknown', title: 'No problems found', text: 'We could not load what we know about problems. Checked 7 minutes ago.' })
  assert.doesNotMatch(headline(parts, { ...all(), folio: { status: 'down' } }, now, now, false).text, /Everything else/)
})

test('counts a scheduled or started check, never what a pull request runs', () => {
  const run = (event, time) => ({ event, updated_at: `2027-01-20T${time}:00Z` })
  assert.equal(lastCheck([run('pull_request', '09:58'), run('schedule', '08:00')]), Date.parse('2027-01-20T08:00:00Z'))
  assert.equal(lastCheck([run('pull_request', '09:58')]), undefined)
})

test('says that everything works only after a recent check of every part', () => {
  assert.deepEqual(headline(parts, all(), now - minutes(7), now), { tone: 'up', title: 'Everything works', text: 'Checked 7 minutes ago.' })
  assert.equal(headline(parts, all(), now - minutes(180), now).title, 'Our checks are late')
  assert.equal(headline(parts, all(), undefined, now).tone, 'unknown')
  assert.equal(headline(parts, { ...all(), pulse: { status: 'unknown' } }, now, now).title, 'We cannot tell right now')
  assert.equal(headline(parts, {}, now, now).tone, 'unknown')
})

test('names the one part that is slow or down', () => {
  const slow = headline(parts, { ...all(), assistants: { status: 'degraded' } }, now - minutes(3), now)
  assert.deepEqual(slow, { tone: 'slow', title: 'Assistants are slow right now', text: 'Everything else works. Checked 3 minutes ago.' })
  assert.equal(headline(parts, { ...all(), folio: { status: 'down' } }, now, now).title, 'Folio is not working')
  const both = headline(parts, { ...all(), folio: { status: 'down' }, assistants: { status: 'degraded' } }, now, now)
  assert.equal(both.title, 'Folio is not working')
  assert.doesNotMatch(both.text, /Everything else/)
  assert.equal(headline(parts, all('down'), now, now).title, 'Some parts are not working')
})

test('does not say that the rest works when a check did not load', () => {
  const top = headline(parts, { ...all(), assistants: { status: 'down' }, pulse: { status: 'unknown' } }, now, now)
  assert.equal(top.title, 'Assistants are not working')
  assert.doesNotMatch(top.text, /Everything else/)
})

test('takes incidents from locked issues with the name of a check, never from a visitor', () => {
  assert.deepEqual(readIncidents([issue()], slugs), [{ number: 7, slugs: ['assistants'], status: 'down', start: Date.parse('2027-01-20T09:00:00Z'), end: undefined }])
  assert.deepEqual(readIncidents([issue({ locked: false }), issue({ labels: [{ name: 'status' }] }), issue({ pull_request: {} })], slugs), [])
  assert.equal(readIncidents([issue({ title: '⚠️ Assistants has degraded performance' })], slugs)[0].status, 'degraded')
})

test('an incident a person opens shows, also when the checks see nothing', () => {
  const open = readIncidents([issue({ title: 'Assistants are slow' })], slugs)
  assert.equal(headline(parts, withIncidents(all(), open), now, now).title, 'Assistants are slow right now')
  const closed = readIncidents([issue({ closed_at: '2027-01-20T09:30:00Z' })], slugs)
  assert.equal(headline(parts, withIncidents(all(), closed), now, now).tone, 'up')
})

test('shows the notes of people, newest first, and leaves out those of the checks', () => {
  const wrote = (type, time, body) => ({ event: 'commented', user: { type }, created_at: `2027-01-20T${time}:00Z`, body })
  const lock = time => ({ event: 'locked', created_at: `2027-01-20T${time}:00Z` })
  const notes = readNotes([
    lock('09:01'),
    wrote('User', '09:05', 'We found the cause.'),
    wrote('Bot', '09:06', '**Resolved:** back up'),
    wrote('User', '09:20', ' It is fixed. '),
  ])
  assert.deepEqual(notes.map(note => note.text), ['It is fixed.', 'We found the cause.'])
})

test('leaves out what anyone could write before the issue was locked', () => {
  const wrote = (time, body) => ({ event: 'commented', user: { type: 'User' }, created_at: `2027-01-20T${time}:00Z`, body })
  const lock = time => ({ event: 'locked', created_at: `2027-01-20T${time}:00Z` })
  assert.deepEqual(readNotes([wrote('09:02', 'A stranger'), lock('09:03'), wrote('09:04', 'Ours')]).map(note => note.text), ['Ours'])
  assert.deepEqual(readNotes([lock('09:03'), wrote('09:04', 'A stranger'), lock('09:05')]), [])
  assert.deepEqual(readNotes([wrote('09:02', 'A stranger')]), [])
})

test('the first line of an incident says nothing about our check', () => {
  assert.equal(firstNote(parts, readIncidents([issue()], slugs)[0]).text, 'Assistants: not working. We are looking.')
})

test('a bar is two days, and says nothing about the time before the first check', () => {
  const drawn = bars(['assistants'], now - days(9), [], now)
  assert.equal(drawn.length, BARS)
  assert.deepEqual(drawn.slice(-6), ['none', 'up', 'up', 'up', 'up', 'up'])
  assert.ok(drawn.slice(0, -5).every(bar => bar === 'none'))
  assert.ok(bars(['assistants'], undefined, [], now).every(bar => bar === 'none'))
})

test('colours the bars an incident touches, in the row of its check only', () => {
  const incidents = readIncidents([issue({ created_at: '2027-01-15T09:00:00Z', closed_at: '2027-01-17T12:00:00Z' })], slugs)
  assert.deepEqual(bars(['assistants'], 0, incidents, now).slice(-4), ['up', 'down', 'down', 'up'])
  assert.ok(bars(['shapehub'], 0, incidents, now).every(bar => bar === 'up'))
})

test('one app that is down marks the row of our own apps', () => {
  const drawn = rows(parts, { ...all(), recall: { status: 'down', since: 0 } }, [], now)
  assert.deepEqual(drawn.map(row => row.status), ['up', 'up', 'up', 'up', 'down'])
  assert.equal(drawn[4].bars.at(-1), 'down')
  assert.ok(rows(parts, {}, [], now).every(row => row.status === 'unknown' && row.bars.every(bar => bar === 'none')))
})

test('lists what ended in the last 90 days', () => {
  const ended = readIncidents([
    issue({ closed_at: '2027-01-20T09:42:00Z' }),
    issue({ number: 1, created_at: '2026-08-01T00:00:00Z', closed_at: '2026-08-01T02:00:00Z' }),
    issue({ number: 9 }),
  ], slugs)
  assert.deepEqual(past(parts, ended, now), [{ number: 7, time: Date.parse('2027-01-20T09:00:00Z'), text: 'Assistants: not working for 42 minutes.' }])
})

test('writes times in words', () => {
  assert.deepEqual([0, 5, 60, 180, 60 * 72].map(count => ago(minutes(count))), ['a minute ago', '5 minutes ago', 'an hour ago', '3 hours ago', '3 days ago'])
  assert.deepEqual([0, 5, 60, 180, 60 * 72].map(count => duration(minutes(count))), ['1 minute', '5 minutes', '1 hour', '3 hours', '3 days'])
})
