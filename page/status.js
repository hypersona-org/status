/**
 * What the page says, worked out from what the checks wrote. No network and no document here, so all of it is tested
 * (test/status.test.js). The one rule: never say that something works unless a recent check says so.
 */

const DAY = 24 * 60 * 60 * 1000
export const BARS = 45
const DAYS_PER_BAR = 2
/** GitHub starts scheduled runs late when it is busy. After this long without one the page says so. */
export const LATE = 2 * 60 * 60 * 1000

const worse = { up: 0, unknown: 1, degraded: 2, down: 3 }
const worst = states => states.reduce((a, b) => (worse[b] > worse[a] ? b : a), 'up')

/** Assistants answers 401 because nobody is signed in: `expectedStatusCodes` in .upptimerc.yml. */
export const expected = { assistants: [401] }

/**
 * Upptime calls every answer over `maxResponseTime` slow, also when that answer is an error or no answer (0). Slow is
 * for a part that does work.
 */
const slowOrDown = (slug, code) => {
  // No code was written down, so Upptime's own word stands.
  if (Number.isNaN(code)) return 'degraded'
  return (expected[slug]?.includes(code) ?? (code >= 200 && code < 400)) ? 'degraded' : 'down'
}

/** One history/{slug}.yml file, as Upptime writes it: a flat list of `key: value` lines. */
export function readHistory(slug, text) {
  const value = key => text.match(new RegExp(`^${key}: (.+)$`, 'm'))?.[1].trim()
  const status = value('status')
  const since = Date.parse(value('startTime') ?? '')
  const known = ['up', 'down'].includes(status) ? status : 'unknown'
  return {
    status: status === 'degraded' ? slowOrDown(slug, Number(value('code'))) : known,
    since: Number.isNaN(since) ? undefined : since,
  }
}

/**
 * The incidents among the repository's issues. Only a member can put the `status` label on an issue or lock it, so an
 * issue that a visitor opens never reaches the page.
 */
export function readIncidents(issues, slugs) {
  return issues
    .filter(issue => !issue.pull_request && issue.locked)
    .map(issue => {
      const labelled = issue.labels.map(label => label.name).filter(name => slugs.includes(name))
      // Upptime writes the answer in the issue. A person does not, and then the word in the title counts.
      const code = Number(issue.body?.match(/^- HTTP code: (\d+)/m)?.[1])
      return {
        number: issue.number,
        slugs: labelled,
        status: /degraded|slow/i.test(issue.title) ? slowOrDown(labelled[0], code) : 'down',
        start: Date.parse(issue.created_at),
        end: issue.closed_at ? Date.parse(issue.closed_at) : undefined,
      }
    })
    .filter(incident => incident.slugs.length > 0)
    .sort((a, b) => b.start - a.start)
}

/**
 * Our notes on an incident, newest first, from the issue's timeline. Anyone can write on an issue until it is locked, so
 * only what was written after the last lock is ours. Upptime's own comments are left out: the page says the same.
 */
export function readNotes(timeline) {
  const locked = Math.max(...timeline.filter(event => event.event === 'locked').map(event => Date.parse(event.created_at)))
  return timeline
    .filter(event => event.event === 'commented' && Number.isFinite(locked) && Date.parse(event.created_at) > locked)
    .filter(comment => comment.user?.type !== 'Bot' && comment.body?.trim())
    .map(comment => ({ time: Date.parse(comment.created_at), text: comment.body.trim() }))
    .sort((a, b) => b.time - a.time)
}

/** When the last check ended. A pull request can bring its own check.yml, and what that runs is not a check. */
export function lastCheck(runs) {
  const run = runs.find(({ event }) => event === 'schedule' || event === 'workflow_dispatch')
  return run && Date.parse(run.updated_at)
}

/**
 * The state of each check, with the open incidents on top: a person can open one for something the checks do not see,
 * and the page must not say that everything works above it.
 */
export function withIncidents(history, incidents) {
  const open = incidents.filter(incident => incident.end === undefined)
  return Object.fromEntries(Object.entries(history).map(([slug, state]) => [slug, {
    ...state, status: worst([state.status, ...open.filter(incident => incident.slugs.includes(slug)).map(incident => incident.status)]),
  }]))
}

/** 45 bars of two days, oldest first. A bar from before the first check is `none`: we do not know, so we do not say. */
export function bars(slugs, since, incidents, now) {
  return Array.from({ length: BARS }, (_, index) => {
    const end = now - (BARS - 1 - index) * DAYS_PER_BAR * DAY
    const start = end - DAYS_PER_BAR * DAY
    if (since === undefined || end < since) return 'none'
    return worst(incidents
      .filter(incident => incident.slugs.some(slug => slugs.includes(slug)))
      .filter(incident => incident.start < end && (incident.end ?? now) >= start)
      .map(incident => incident.status))
  })
}

export function rows(parts, history, incidents, now) {
  return parts.map(part => {
    const slugs = Object.keys(part.checks)
    const states = slugs.map(slug => history[slug] ?? { status: 'unknown' })
    const known = states.map(state => state.since).filter(since => since !== undefined)
    const status = worst(states.map(state => state.status))
    const row = bars(slugs, known.length ? Math.min(...known) : undefined, incidents, now)
    if (status === 'down' || status === 'degraded') row[BARS - 1] = worst([row[BARS - 1], status].filter(s => s !== 'none'))
    return { name: part.name, note: part.note, status, bars: row }
  })
}

export function ago(milliseconds) {
  const minutes = Math.floor(milliseconds / 60000)
  if (minutes < 2) return 'a minute ago'
  if (minutes < 60) return `${minutes} minutes ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return hours === 1 ? 'an hour ago' : `${hours} hours ago`
  return `${Math.floor(hours / 24)} days ago`
}

const troubled = (parts, history, status) => parts.flatMap(part => Object.entries(part.checks)
  .filter(([slug]) => history[slug]?.status === status)
  .map(([, name]) => ({ name, verb: part.verb })))

/**
 * The panel at the top: its colour, its headline and the line under it. `checked` is when the last run ended. Without the
 * incidents (`complete` is false) it never says that everything works: a person may have opened one.
 */
export function headline(parts, history, checked, now, complete = true) {
  const slugs = parts.flatMap(part => Object.keys(part.checks))
  const when = checked === undefined ? '' : `Checked ${ago(now - checked)}.`
  const down = troubled(parts, history, 'down')
  const slow = troubled(parts, history, 'degraded')
  if (down.length || slow.length) {
    const [list, words] = down.length ? [down, 'not working'] : [slow, 'slow right now']
    const title = list.length === 1 ? `${list[0].name} ${list[0].verb} ${words}` : `Some parts are ${words}`
    const rest = complete && down.length + slow.length === 1 && slugs.every(slug => history[slug] && history[slug].status !== 'unknown')
    return { tone: down.length ? 'down' : 'slow', title, text: [rest ? 'Everything else works.' : '', when].filter(Boolean).join(' ') }
  }
  if (slugs.some(slug => (history[slug]?.status ?? 'unknown') === 'unknown')) {
    return { tone: 'unknown', title: 'We cannot tell right now', text: 'The results of the checks did not load. Try again in a minute.' }
  }
  if (checked === undefined) return { tone: 'unknown', title: 'No problems found', text: 'We could not load when the last check ran.' }
  if (now - checked > LATE) {
    return { tone: 'unknown', title: 'Our checks are late', text: `The last one ran ${ago(now - checked)} and found no problems.` }
  }
  if (!complete) return { tone: 'unknown', title: 'No problems found', text: `We could not load what we know about problems. ${when}` }
  return { tone: 'up', title: 'Everything works', text: when }
}

const names = (parts, slugs) => parts.flatMap(part => Object.entries(part.checks)).filter(([slug]) => slugs.includes(slug)).map(([, name]) => name)

export function duration(milliseconds) {
  const minutes = Math.max(1, Math.round(milliseconds / 60000))
  if (minutes < 60) return minutes === 1 ? '1 minute' : `${minutes} minutes`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return hours === 1 ? '1 hour' : `${hours} hours`
  return `${Math.round(hours / 24)} days`
}

/** Incidents that ended in the last 90 days, in words. */
export function past(parts, incidents, now) {
  return incidents
    .filter(incident => incident.end !== undefined && incident.end > now - 90 * DAY)
    .map(incident => ({
      number: incident.number,
      time: incident.start,
      text: `${names(parts, incident.slugs).join(', ')}: ${incident.status === 'down' ? 'not working' : 'slow'} for ${duration(incident.end - incident.start)}.`,
    }))
}

/** The first line of an open incident. It does not name our check, which sees nothing of some that a person opens. */
export function firstNote(parts, incident) {
  const what = names(parts, incident.slugs).join(', ')
  return { time: incident.start, text: `${what}: ${incident.status === 'down' ? 'not working' : 'slower than usual'}. We are looking.` }
}
