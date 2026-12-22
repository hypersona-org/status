import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parts, repository } from '../page/parts.js'
import { expected } from '../page/status.js'

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
const config = read('.upptimerc.yml')

test('every check is in one row of the page, and every row has a check', () => {
  const slugs = [...config.matchAll(/^ {4}slug: (\S+)$/gm)].map(match => match[1])
  assert.deepEqual(parts.flatMap(part => Object.keys(part.checks)), slugs)
  assert.equal(config.match(/^ {2}- name: /gm).length, slugs.length)
})

test('the page expects the same answers as the checks', () => {
  const codes = config.split(/^ {2}- name: /m).slice(1).flatMap(site => {
    const listed = site.match(/expectedStatusCodes:\n((?: {6}- \d+\n)+)/)?.[1].match(/\d+/g).map(Number)
    return listed ? [[site.match(/slug: (\S+)/)[1], listed]] : []
  })
  assert.deepEqual(Object.fromEntries(codes), expected)
})

test('the page reads the repository the checks write to', () => {
  assert.equal(`${config.match(/^owner: (\S+)$/m)[1]}/${config.match(/^repo: (\S+)$/m)[1]}`, repository)
})

test('checks only public addresses, with no secret in them', () => {
  for (const [, url] of config.matchAll(/^ {4}url: (\S+)$/gm)) assert.match(url, /^https:\/\/([a-z]+\.hypersona|shapehub)\.org\/[a-z/-]*$/)
  assert.match(config, /^secrets: \[\]$/m)
})

test('the page loads nothing from outside but the checks', () => {
  const html = read('page/index.html')
  assert.match(html, /default-src 'none'; script-src 'self'; style-src 'self'/)
  assert.doesNotMatch(html, /(?:src|srcset)="https?:|<link rel="stylesheet" href="http| style="/)
  assert.doesNotMatch(read('page/page.js'), /innerHTML|insertAdjacentHTML|outerHTML/)
})
