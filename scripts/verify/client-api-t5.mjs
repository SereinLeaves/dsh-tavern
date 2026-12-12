/**
 * T5 frontend↔backend contract regressions.
 *
 * The client API is a thin fetch wrapper; a path typo silently 404s at runtime.
 * These tests mock `fetch`, call every T5 method on the real `tavernApi`
 * singleton, and assert the exact path / method / body it emits. Together with
 * api-regressions.mjs (which exercises the same routes server-side), this pins
 * both ends of the contract so a future edit cannot drift one side alone.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { tavernApi } from '../../src/client/api.ts'

/** Install a fetch that records the last request and returns an empty 200. */
function captureFetch() {
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (path, init) => {
    calls.push({ path, init: init ?? {}, method: (init?.method ?? 'GET').toUpperCase() })
    return { ok: true, status: 200, text: async () => '{}', json: async () => ({}) }
  }
  return {
    calls,
    restore() { globalThis.fetch = original },
  }
}

test('T5 client emits the exact player-profile CRUD contract', async () => {
  const cap = captureFetch()
  try {
    await tavernApi.createPlayerProfile({ name: '旅人', description: '{{user}} 是船长' })
    await tavernApi.updatePlayerProfile('p1', { name: '船长' })
    await tavernApi.deletePlayerProfile('p1')
    assert.equal(cap.calls.length, 3)
    assert.deepEqual(
      cap.calls.map(c => `${c.method} ${c.path}`),
      [
        'POST /tavern/player-profiles',
        'PUT /tavern/player-profiles/p1',
        'DELETE /tavern/player-profiles/p1',
      ],
    )
    assert.deepEqual(JSON.parse(cap.calls[0].init.body), { name: '旅人', description: '{{user}} 是船长' })
    assert.deepEqual(JSON.parse(cap.calls[1].init.body), { name: '船长' })
  } finally {
    cap.restore()
  }
})

test('T5 client emits the exact checkpoint + branch contract', async () => {
  const cap = captureFetch()
  try {
    await tavernApi.listCheckpoints('play 1')            // id needs URL encoding
    await tavernApi.saveCheckpoint('play 1', { name: '存档', point: { kind: 'assistant', id: 'm1' } })
    await tavernApi.openCheckpoint('play 1', 'cp/1')
    await tavernApi.branchFromCheckpoint('play 1', { checkpointId: 'cp1', name: '分支' })
    assert.equal(cap.calls.length, 4)
    assert.deepEqual(cap.calls.map(c => `${c.method} ${c.path}`), [
      'GET /tavern/plays/play%201/checkpoints',
      'POST /tavern/plays/play%201/messages/checkpoint',
      'POST /tavern/plays/play%201/checkpoints/cp%2F1',
      'POST /tavern/plays/play%201/messages/branch',
    ])
    // All POST bodies must be valid JSON objects (the backend expects JSON).
    for (const call of cap.calls.filter(c => c.method === 'POST')) {
      assert.deepEqual(typeof JSON.parse(call.init.body), 'object')
    }
  } finally {
    cap.restore()
  }
})

test('T5 client emits the exact memory contract (save + draft)', async () => {
  const cap = captureFetch()
  try {
    await tavernApi.saveCharacterMemory('p1', 'char 1', { book: { entries: [] } })
    await tavernApi.draftCharacterMemory('p1', { characterId: 'char 1', startMessageId: 'm0' })
    assert.deepEqual(cap.calls.map(c => `${c.method} ${c.path}`), [
      'PUT /tavern/plays/p1/memories/char%201',
      'POST /tavern/plays/p1/memory-draft',
    ])
    assert.deepEqual(JSON.parse(cap.calls[1].init.body), { characterId: 'char 1', startMessageId: 'm0' })
  } finally {
    cap.restore()
  }
})

test('T5 client emits the exact enter + group-send contract', async () => {
  const cap = captureFetch()
  try {
    await tavernApi.enterCharacter('p1', { characterId: 'c1', expectedUpdatedAt: 'v1' })
    await tavernApi.sendGroupMessage('p1', '大家一起聊聊')
    assert.deepEqual(cap.calls.map(c => `${c.method} ${c.path}`), [
      'POST /tavern/plays/p1/enter',
      'POST /tavern/plays/p1/group-send',
    ])
    assert.deepEqual(JSON.parse(cap.calls[1].init.body), { text: '大家一起聊聊' })
  } finally {
    cap.restore()
  }
})

test('T5 client keeps the state snapshot + style contract intact (no regression)', async () => {
  const cap = captureFetch()
  try {
    await tavernApi.state()
    await tavernApi.setStyle('nvt')
    assert.deepEqual(cap.calls.map(c => `${c.method} ${c.path}`), [
      'GET /tavern/state',
      'PUT /tavern/settings',
    ])
    assert.deepEqual(JSON.parse(cap.calls[1].init.body), { style: 'nvt' })
  } finally {
    cap.restore()
  }
})
