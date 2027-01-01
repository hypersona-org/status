/** Loads what the checks wrote and draws it. Text from GitHub is only ever set as text, never as HTML. */
import { parts, repository } from './parts.js'
import { firstNote, headline, lastCheck, past, readHistory, readIncidents, readNotes, rows, withIncidents } from './status.js'

const files = `https://raw.githubusercontent.com/${repository}/main/history`
const api = `https://api.github.com/repos/${repository}`
const slugs = parts.flatMap(part => Object.keys(part.checks))
const word = { up: 'Works', degraded: 'Slow', down: 'Down', unknown: 'Unknown' }

const load = async (url, read) => {
  const answer = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!answer.ok) throw new Error(`${answer.status}`)
  return read(answer)
}
/** Undefined when it did not load: the page then says less, never more. */
const maybe = promise => promise.catch(() => undefined)
const json = answer => answer.json()

const element = (tag, className, text) => {
  const made = document.createElement(tag)
  if (className) made.className = className
  if (text !== undefined) made.textContent = text
  return made
}
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })

const list = (id, notes, format) => document.getElementById(id).replaceChildren(...notes.map(note => {
  const item = element('li')
  item.append(element('b', '', format.format(note.time)), element('span', '', note.text))
  return item
}))

function say({ tone, title, text }) {
  const panel = document.getElementById('now')
  panel.className = `now ${tone}`
  panel.querySelector('h1').textContent = title
  panel.querySelector('p').textContent = text
}

async function draw() {
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()
  const [states, runs, issues] = await Promise.all([
    Promise.all(slugs.map(slug => maybe(load(`${files}/${slug}.yml`, async answer => readHistory(slug, await answer.text()))))),
    maybe(load(`${api}/actions/workflows/check.yml/runs?status=success&branch=main&per_page=20`, json)),
    maybe(load(`${api}/issues?labels=status&state=all&since=${since}&per_page=100`, json)),
  ])
  const now = Date.now()
  const incidents = readIncidents(issues ?? [], slugs)
  const history = withIncidents(Object.fromEntries(slugs.map((slug, index) => [slug, states[index] ?? { status: 'unknown' }])), incidents)
  const top = headline(parts, history, lastCheck(runs?.workflow_runs ?? []), now, issues !== undefined)

  say(top)

  const open = incidents.filter(incident => incident.end === undefined)
  const notes = (await Promise.all(open.map(async incident => [
    ...readNotes(await maybe(load(`${api}/issues/${incident.number}/timeline?per_page=100`, json)) ?? []),
    firstNote(parts, incident),
  ]))).flat().sort((a, b) => b.time - a.time)
  document.getElementById('news').hidden = notes.length === 0
  list('notes', notes, clock)

  document.getElementById('parts').replaceChildren(...rows(parts, history, incidents, now).map(row => {
    const item = element('li')
    const name = element('div')
    name.append(element('b', '', row.name), element('small', '', row.note))
    const bars = element('span', 'bars')
    bars.setAttribute('aria-hidden', 'true')
    // Without the incidents a bar would claim more than we know.
    bars.append(...row.bars.map(bar => element('i', issues ? bar : 'none')))
    item.append(name, bars, element('em', row.status, word[row.status]))
    return item
  }))

  const before = past(parts, incidents, now)
  const started = Math.min(...states.map(state => state?.since ?? Infinity))
  list('before', before, day)
  const none = document.getElementById('none')
  none.hidden = before.length > 0
  none.textContent = !issues ? 'Past problems did not load. Try again in a minute.'
    : now - started < 90 * 24 * 60 * 60 * 1000 ? `Nothing to report since we started checking on ${day.format(started)}.`
      : 'Nothing to report in the last 90 days.'
}

/** An answer we did not expect must not leave an old "Everything works" standing. */
const show = () => draw().catch(() => say({ tone: 'unknown', title: 'We cannot tell right now', text: 'Try again in a minute.' }))

void show()
// GitHub allows a visitor 60 questions an hour, and a drawing asks two or three.
setInterval(() => { if (!document.hidden) void show() }, 5 * 60 * 1000)

document.getElementById('year').textContent = String(new Date().getFullYear())
