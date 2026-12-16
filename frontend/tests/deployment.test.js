import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { apiOrigin, checkApiResponse } from '../src/api/config.js'

test('API origin handles a local proxy, whitespace and an accidental /api suffix', () => {
  assert.equal(apiOrigin(), '')
  assert.equal(apiOrigin(' https://api.example.org/api/ '), 'https://api.example.org')
  assert.equal(apiOrigin('https://api.example.org/'), 'https://api.example.org')
})

test('an HTML fallback or invalid profile cannot create an authenticated state', () => {
  const config = { url: '/auth/me' }
  const profile = { config, data: { id: 1, email: 'qa@example.org' } }
  assert.equal(checkApiResponse(profile), profile)
  assert.throws(() => checkApiResponse({ config, data: '<html/>' }))
  assert.throws(() => checkApiResponse({ config: { url: '/interviews' }, headers: { 'content-type': 'text/html; charset=utf-8' } }))
})

test('SPA rewrites only cover the React routes, leaving assets and API paths alone', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  const paths = [...read('../src/App.jsx').matchAll(/<Route path="(\/[^"]+)"/g)].map(match => match[1])
  const { rewrites } = JSON.parse(read('../vercel.json'))
  assert.deepEqual(rewrites.map(r => r.source).sort(), paths.sort())
  assert.ok(rewrites.every(r => r.destination === '/index.html'))
})
