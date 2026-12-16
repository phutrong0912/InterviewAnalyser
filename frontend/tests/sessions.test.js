import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPages, summarize } from '../src/sessions.js'

test('all pages, including zero and excluding missing and unfinished scores', async () => {
  const interviews = Array.from({ length: 103 }, (_, id) => ({ id, status: 'completed', overall_score: 50 }))
  interviews[100].overall_score = 0
  interviews[101].overall_score = null
  interviews[102].status = 'failed'
  const rows = await collectPages((i, n) => ({ interviews: interviews.slice(i, i+n), total: 103 }), 'interviews')
  assert.equal(summarize(rows).average, 5000 / 101)
  assert.equal(summarize(rows).completed.length, 102)
  assert.equal(summarize([]).average, null)
})

test('broken pagination never becomes an empty or partial success', async () => {
  for (const next of [null, {}, {sessions:[{id:1}]}, {sessions:[],total:2}]) {
    await assert.rejects(collectPages(i => i ? next : {sessions:[{id:1}]}, 'sessions', 1))
  }
})
