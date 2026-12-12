import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request as httpRequest } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LibraryStore } from '../../src/library.ts'
import { PrefsStore } from '../../src/prefs.ts'
import { TavernStorage } from '../../src/storage.ts'
import { tavernHandler } from '../../src/api.ts'
import { normalizeConfig } from '../../src/config.ts'
import { normalizeCard } from '../../src/cardcodec.ts'
import { memorySource, reviewWindow } from '../../src/play.ts'

const logger = { warn() {}, error() {}, info() {} }

test('editing a world book preserves existing book-level metadata through HTTP', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tavern-api-regression-'))
  const library = new LibraryStore(join(root, 'library'), logger)
  await library.load()
  const prefs = new PrefsStore(join(root, 'prefs.json'), logger)
  await prefs.load()
  const storage = new TavernStorage(library, prefs)
  const original = { name: 'Before', description: 'keep description', token_budget: 123,
    scan_depth: 9, recursive_scanning: true, extensions: { custom: 'keep' }, entries: [] }
  await storage.upsertLorebook({ id: 'book-a', name: 'Before', book: original,
    createdAt: '2026-01-01', updatedAt: '2026-01-01' })
  const server = createServer((req, res) => void tavernHandler({ storage, runtime: {}, avatars: {},
    logger, config: normalizeConfig({}), multiAgentAvailable: () => false }, req, res))
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const response = await fetch(`http://127.0.0.1:${server.address().port}/tavern/lorebooks/book-a`, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'After', book: { name: 'After', entries: [] } }),
    })
    assert.equal(response.status, 200)
    const saved = await response.json()
    assert.equal(saved.book.token_budget, 123)
    assert.equal(saved.book.scan_depth, 9)
    assert.equal(saved.book.recursive_scanning, true)
    assert.equal(saved.book.description, 'keep description')
    assert.deepEqual(saved.book.extensions, { custom: 'keep' })
    assert.equal(storage.getLorebook('book-a').name, 'After')
    const reloaded = new LibraryStore(join(root, 'library'), logger)
    await reloaded.load()
    assert.equal(reloaded.lorebook('book-a').book.token_budget, 123)
  } finally {
    server.closeAllConnections()
    if (server.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    await rm(root, { recursive: true, force: true }) // only mkdtemp fixture
  }
})

// ── T3 regressions (玩家档案/存档点/分支/经历/点名/群聊) ─────────────────────

const PLAY_FIXTURE = {
  id: 'play-a', title: '灯塔', characterIds: ['char-a'], multiAgent: true, narratorEnabled: false,
  sessionId: 'sess-a', createdAt: '2026-01-01', updatedAt: 'v1',
}

/** A recording runtime stand-in for the new route dispatch. */
function fakeRuntime() {
  const calls = {
    ensureDirector: [], saveCheckpoint: [], listCheckpoints: [], openCheckpoint: [],
    branchFromCheckpoint: [], draftCharacterMemory: [], enterCharacter: [], sendGroupMessage: [],
  }
  return {
    calls,
    getDirector: () => undefined,
    liveEvents: async () => [],
    ensureDirector: async (...args) => { calls.ensureDirector.push(args); return {} },
    saveCheckpoint: async (playId, input) => {
      calls.saveCheckpoint.push({ playId, input })
      return { id: 'checkpoint-stub', name: input.name, point: input.point, createdAt: '2026-01-01T00:00:00.000Z' }
    },
    listCheckpoints: playId => { calls.listCheckpoints.push(playId); return [] },
    openCheckpoint: async (playId, checkpointId) => {
      calls.openCheckpoint.push({ playId, checkpointId })
      return { id: playId }
    },
    branchFromCheckpoint: async (playId, input) => {
      calls.branchFromCheckpoint.push({ playId, input })
      return { id: 'play-branch-stub', branchOrigin: input }
    },
    draftCharacterMemory: async (playId, characterId, startMessageId) => {
      calls.draftCharacterMemory.push({ playId, characterId, startMessageId })
      return { text: '草稿', expectedUpdatedAt: 'x', draftSource: { sessionId: 's', count: 0, digest: 'd' } }
    },
    enterCharacter: async (playId, characterId, expectedUpdatedAt) => {
      calls.enterCharacter.push({ playId, characterId, expectedUpdatedAt })
      return { id: playId }
    },
    sendGroupMessage: async (playId, text) => { calls.sendGroupMessage.push({ playId, text }) },
  }
}

/** Boot a throwaway tavern HTTP server around one runtime stand-in. */
async function withServer(runtime, run, depsExtra = {}) {
  const root = await mkdtemp(join(tmpdir(), 'tavern-api-t3-'))
  const library = new LibraryStore(join(root, 'library'), logger)
  await library.load()
  const prefs = new PrefsStore(join(root, 'prefs.json'), logger)
  await prefs.load()
  const storage = new TavernStorage(library, prefs)
  const server = createServer((req, res) => void tavernHandler({
    storage, runtime, avatars: {}, logger, config: normalizeConfig({}),
    multiAgentAvailable: () => false, ...depsExtra,
  }, req, res))
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    await run({ storage, base: `http://127.0.0.1:${server.address().port}`, runtime, server })
  } finally {
    server.closeAllConnections()
    if (server.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    await rm(root, { recursive: true, force: true }) // only mkdtemp fixture
  }
}

/** JSON request helper returning `{ status, body }`. */
async function json(base, path, options = {}) {
  const response = await fetch(base + path, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers ?? {}) },
    ...(options.body !== undefined && typeof options.body !== 'string'
      ? { body: JSON.stringify(options.body) }
      : {}),
  })
  return { status: response.status, body: await response.json() }
}

test('player-profiles CRUD and validation answer over HTTP', async () => {
  await withServer(fakeRuntime(), async ({ storage, base }) => {
    const created = await json(base, '/tavern/player-profiles', {
      method: 'POST', body: { name: '旅人', description: '背包里有一盏灯' },
    })
    assert.equal(created.status, 201)
    assert.equal(created.body.name, '旅人')
    assert.equal(created.body.description, '背包里有一盏灯')
    assert.ok(String(created.body.id).startsWith('player-'))
    const newlineName = await json(base, '/tavern/player-profiles', {
      method: 'POST', body: { name: '跨行\n名称', description: '' },
    })
    assert.equal(newlineName.status, 400)
    assert.equal(newlineName.body.error, '玩家名称须为 1–80 字符的单行文本')
    const emptyName = await json(base, '/tavern/player-profiles', { method: 'POST', body: { name: '  ', description: '' } })
    assert.equal(emptyName.status, 400)
    const longName = await json(base, '/tavern/player-profiles', {
      method: 'POST', body: { name: 'x'.repeat(81), description: '' },
    })
    assert.equal(longName.status, 400)
    const longDesc = await json(base, '/tavern/player-profiles', {
      method: 'POST', body: { name: 'ok', description: 'x'.repeat(12001) },
    })
    assert.equal(longDesc.status, 400)
    assert.equal(longDesc.body.error, '玩家描述须为 12,000 字符以内的文本')
    const updated = await json(base, `/tavern/player-profiles/${created.body.id}`, {
      method: 'PUT', body: { name: '提灯人', description: '改过的描述' },
    })
    assert.equal(updated.status, 200)
    assert.equal(updated.body.name, '提灯人')
    assert.equal(storage.getPlayerProfile(created.body.id).description, '改过的描述')
    const missing = await json(base, '/tavern/player-profiles/player-none', { method: 'PUT', body: { name: 'x' } })
    assert.equal(missing.status, 404)
    assert.equal(missing.body.error, '玩家档案不存在')
    const removed = await json(base, `/tavern/player-profiles/${created.body.id}`, { method: 'DELETE' })
    assert.equal(removed.status, 200)
    assert.equal(storage.getPlayerProfile(created.body.id), undefined)
    const removeMissing = await json(base, '/tavern/player-profiles/player-none', { method: 'DELETE' })
    assert.equal(removeMissing.status, 404)
  })
})

test('state snapshot exposes playerProfiles and per-play groupReply/profile fields', async () => {
  await withServer(fakeRuntime(), async ({ storage, base }) => {
    await storage.upsertPlayerProfile({ id: 'player-1', name: '旅人', description: 'd' })
    await storage.upsertPlay({
      ...PLAY_FIXTURE, groupReply: { main: 'auto', others: 'click' },
      playerProfileId: 'player-1', playerProfile: { id: 'player-1', name: '旅人', description: 'd' },
      authorNote: '记得带灯',
    })
    const { status, body } = await json(base, '/tavern/state')
    assert.equal(status, 200)
    assert.equal(body.playerProfiles.length, 1)
    assert.equal(body.playerProfiles[0].name, '旅人')
    const [play] = body.plays
    assert.deepEqual(play.groupReply, { main: 'auto', others: 'click' })
    assert.equal(play.playerProfileId, 'player-1')
    assert.equal(play.playerProfile.name, '旅人')
    assert.equal(play.authorNote, '记得带灯')
  })
})

test('play create/update accept player profile, author note and group reply patches', async () => {
  await withServer(fakeRuntime(), async ({ storage, base }) => {
    await storage.upsertCharacter({
      id: 'char-a', source: 'manual', createdAt: '', updatedAt: '',
      card: normalizeCard({ name: 'Alice', first_mes: '你来了。', alternate_greetings: ['又见面了。'] }),
    })
    await storage.upsertPlayerProfile({ id: 'player-1', name: '旅人', description: '带灯' })
    const created = await json(base, '/tavern/plays', {
      method: 'POST',
      body: {
        characterIds: ['char-a'], playerProfileId: 'player-1', authorNote: '  记得带灯  ',
        groupReply: { main: 'auto', others: 'click' }, greetingIndex: -1,
      },
    })
    assert.equal(created.status, 201)
    assert.equal(created.body.playerProfile.name, '旅人')
    assert.equal(created.body.playerProfileId, 'player-1')
    assert.equal(created.body.authorNote, '记得带灯')
    assert.deepEqual(created.body.groupReply, { main: 'auto', others: 'click' })
    assert.equal(created.body.greetingIndex, -1)
    assert.equal(created.body.greeting, undefined)
    const badProfile = await json(base, '/tavern/plays', {
      method: 'POST', body: { characterIds: ['char-a'], playerProfileId: 'player-none' },
    })
    assert.equal(badProfile.status, 400)
    assert.equal(badProfile.body.error, '玩家档案不存在')
    const badGreeting = await json(base, '/tavern/plays', {
      method: 'POST', body: { characterIds: ['char-a'], greetingIndex: 5 },
    })
    assert.equal(badGreeting.status, 400)
    assert.equal(badGreeting.body.error, '所选开场不存在，请重新选择')
    // Default opening lands on the first non-empty greeting.
    const plain = await json(base, '/tavern/plays', { method: 'POST', body: { characterIds: ['char-a'] } })
    assert.equal(plain.status, 201)
    assert.equal(plain.body.greetingIndex, 0)
    assert.equal(plain.body.greeting, '你来了。')

    await storage.upsertPlay(PLAY_FIXTURE)
    const stale = await json(base, '/tavern/plays/play-a', {
      method: 'PUT', body: { expectedUpdatedAt: 'nope', title: 'x' },
    })
    assert.equal(stale.status, 409)
    assert.equal(stale.body.error, '会话设置已变化，请重新打开设置后再保存')
    const longNote = await json(base, '/tavern/plays/play-a', {
      method: 'PUT', body: { expectedUpdatedAt: 'v1', authorNote: 'x'.repeat(12001) },
    })
    assert.equal(longNote.status, 400)
    assert.equal(longNote.body.error, '作者注须为 12,000 字符以内的文本')
    const badGroup = await json(base, '/tavern/plays/play-a', {
      method: 'PUT', body: { expectedUpdatedAt: 'v1', groupReply: { main: 'sometimes', others: 'click' } },
    })
    assert.equal(badGroup.status, 400)
    assert.equal(badGroup.body.error, '群聊回复方式无效')
    const noMulti = await json(base, '/tavern/plays/play-a', {
      method: 'PUT', body: { expectedUpdatedAt: 'v1', multiAgent: true },
    })
    assert.equal(noMulti.status, 400)
    assert.equal(noMulti.body.error, '当前环境未启用多角色支持')
    const badMode = await json(base, '/tavern/plays/play-a', {
      method: 'PUT', body: { expectedUpdatedAt: 'v1', narratorEnabled: 'yes' },
    })
    assert.equal(badMode.status, 400)
    assert.equal(badMode.body.error, '模式必须是开关')
    const patched = await json(base, '/tavern/plays/play-a', {
      method: 'PUT', body: { expectedUpdatedAt: 'v1', authorNote: '保持距离', groupReply: { main: 'click', others: 'auto' } },
    })
    assert.equal(patched.status, 200)
    assert.equal(patched.body.authorNote, '保持距离')
    assert.deepEqual(patched.body.groupReply, { main: 'click', others: 'auto' })
    const cleared = await json(base, '/tavern/plays/play-a', {
      method: 'PUT', body: { expectedUpdatedAt: patched.body.updatedAt, playerProfileId: null },
    })
    assert.equal(cleared.status, 200)
    assert.equal(cleared.body.playerProfile, undefined)
    assert.equal(storage.getPlay('play-a').playerProfileId, undefined)
  })
})

test('checkpoint and branch routes validate operations and dispatch to the runtime', async () => {
  await withServer(fakeRuntime(), async ({ storage, base, runtime }) => {
    await storage.upsertPlay(PLAY_FIXTURE)
    const listed = await json(base, '/tavern/plays/play-a/checkpoints')
    assert.equal(listed.status, 200)
    assert.deepEqual(listed.body, [])
    assert.deepEqual(runtime.calls.listCheckpoints, ['play-a'])
    const noRequestId = await json(base, '/tavern/plays/play-a/messages/checkpoint', {
      method: 'POST', body: { sourceSessionId: 'sess-a', point: { kind: 'user', id: 'm1' }, name: '存档' },
    })
    assert.equal(noRequestId.status, 400)
    assert.equal(noRequestId.body.error, '缺少有效的操作编号')
    const badName = await json(base, '/tavern/plays/play-a/messages/checkpoint', {
      method: 'POST',
      body: { sourceSessionId: 'sess-a', point: { kind: 'user', id: 'm1' }, name: '', requestId: '11111111-1111-4111-8111-111111111111' },
    })
    assert.equal(badName.status, 400)
    assert.equal(badName.body.error, '请输入 1–100 字的存档名')
    const noSession = await json(base, '/tavern/plays/play-a/messages/checkpoint', {
      method: 'POST', body: { point: { kind: 'user', id: 'm1' }, name: '存档', requestId: '11111111-1111-4111-8111-111111111111' },
    })
    assert.equal(noSession.status, 400)
    assert.equal(noSession.body.error, '缺少会话版本')
    const noPoint = await json(base, '/tavern/plays/play-a/messages/checkpoint', {
      method: 'POST', body: { sourceSessionId: 'sess-a', name: '存档', requestId: '11111111-1111-4111-8111-111111111111' },
    })
    assert.equal(noPoint.status, 400)
    assert.equal(noPoint.body.error, '缺少有效的消息位置')
    const saved = await json(base, '/tavern/plays/play-a/checkpoints', {
      method: 'POST',
      body: { sourceSessionId: 'sess-a', point: { kind: 'user', id: 'm1' }, name: '开场后', requestId: '11111111-1111-4111-8111-111111111111' },
    })
    assert.equal(saved.status, 201)
    assert.equal(saved.body.name, '开场后')
    assert.deepEqual(runtime.calls.saveCheckpoint[0].input.point, { kind: 'user', id: 'm1' })
    assert.equal(runtime.calls.saveCheckpoint[0].playId, 'play-a')
    const opened = await json(base, '/tavern/plays/play-a/checkpoints/checkpoint-stub', { method: 'POST' })
    assert.equal(opened.status, 200)
    assert.deepEqual(runtime.calls.openCheckpoint[0], { playId: 'play-a', checkpointId: 'checkpoint-stub' })
    const branched = await json(base, '/tavern/plays/play-a/messages/branch', {
      method: 'POST', body: { checkpointId: 'checkpoint-stub', requestId: '22222222-2222-4222-8222-222222222222' },
    })
    assert.equal(branched.status, 201)
    assert.equal(runtime.calls.branchFromCheckpoint[0].input.checkpointId, 'checkpoint-stub')
    assert.equal(runtime.calls.branchFromCheckpoint[0].input.point, undefined)
    const branchNoSession = await json(base, '/tavern/plays/play-a/messages/branch', {
      method: 'POST', body: { point: { kind: 'user', id: 'm1' }, requestId: '22222222-2222-4222-8222-222222222222' },
    })
    assert.equal(branchNoSession.status, 400)
    assert.equal(branchNoSession.body.error, '缺少会话版本')
  })
})

test('memories PUT answers the dist validation matrix and saves the memory record', async () => {
  await withServer(fakeRuntime(), async ({ storage, base }) => {
    await storage.upsertPlay(PLAY_FIXTURE)
    await storage.upsertCharacter({ id: 'char-a', source: 'manual', createdAt: '', updatedAt: '', card: normalizeCard({ name: 'Alice' }) })
    const missingPlay = await json(base, '/tavern/plays/play-none/memories/char-a', {
      method: 'PUT', body: { expectedUpdatedAt: 'v1', enabled: true, book: { entries: [] } },
    })
    assert.equal(missingPlay.status, 404)
    assert.equal(missingPlay.body.error, '酒馆会话不存在')
    const noMember = await json(base, '/tavern/plays/play-a/memories/char-z', {
      method: 'PUT', body: { expectedUpdatedAt: 'v1', enabled: true, book: { entries: [] } },
    })
    assert.equal(noMember.status, 400)
    assert.equal(noMember.body.error, '请先将角色加入当前会话')
    const stale = await json(base, '/tavern/plays/play-a/memories/char-a', {
      method: 'PUT', body: { expectedUpdatedAt: 'nope', enabled: true, book: { entries: [] } },
    })
    assert.equal(stale.status, 409)
    assert.equal(stale.body.error, '会话已变化，请重新打开经历记忆')
    const missingFields = await json(base, '/tavern/plays/play-a/memories/char-a', {
      method: 'PUT', body: { expectedUpdatedAt: 'v1', enabled: true },
    })
    assert.equal(missingFields.status, 400)
    assert.equal(missingFields.body.error, '缺少经历内容或启用状态')
    const badInterval = await json(base, '/tavern/plays/play-a/memories/char-a', {
      method: 'PUT',
      body: { expectedUpdatedAt: 'v1', enabled: true, book: { entries: [] }, autoReview: { enabled: true, interval: 1 } },
    })
    assert.equal(badInterval.status, 400)
    assert.equal(badInterval.body.error, '检查间隔须为 2 到 50 轮')
    const badRequestReview = await json(base, '/tavern/plays/play-a/memories/char-a', {
      method: 'PUT',
      body: { expectedUpdatedAt: 'v1', enabled: true, book: { entries: [] }, requestReview: 'yes' },
    })
    assert.equal(badRequestReview.status, 400)
    assert.equal(badRequestReview.body.error, '重查标记无效')
    const reviewWithoutEnable = await json(base, '/tavern/plays/play-a/memories/char-a', {
      method: 'PUT',
      body: { expectedUpdatedAt: 'v1', enabled: false, book: { entries: [] }, requestReview: true },
    })
    assert.equal(reviewWithoutEnable.status, 400)
    assert.equal(reviewWithoutEnable.body.error, '请先启用角色经历和自动检查')
    const staleDraft = await json(base, '/tavern/plays/play-a/memories/char-a', {
      method: 'PUT',
      body: {
        expectedUpdatedAt: 'v1', enabled: true, book: { entries: [] },
        draftSource: { sessionId: 'sess-a', count: 3, digest: 'nope' },
      },
    })
    assert.equal(staleDraft.status, 409)
    assert.equal(staleDraft.body.error, '对话来源已变化，请重新总结')
    const saved = await json(base, '/tavern/plays/play-a/memories/char-a', {
      method: 'PUT',
      body: {
        expectedUpdatedAt: 'v1', enabled: true, name: '与旅人的经历', book: { entries: [] },
        autoReview: { enabled: true, interval: 5 },
        draftSource: memorySource(reviewWindow([]).prefix, 'sess-a'),
      },
    })
    assert.equal(saved.status, 200)
    const memory = storage.getPlay('play-a').characterMemories['char-a']
    assert.equal(memory.enabled, true)
    assert.equal(memory.name, '与旅人的经历')
    assert.equal(memory.suspended, false)
    assert.equal(memory.autoReview.enabled, true)
    assert.equal(memory.autoReview.interval, 5)
    assert.deepEqual(memory.summarySource, memorySource(reviewWindow([]).prefix, 'sess-a'))
  })
})

test('memory-draft, enter and group-send routes validate and dispatch to the runtime', async () => {
  await withServer(fakeRuntime(), async ({ storage, base, runtime }) => {
    await storage.upsertPlay(PLAY_FIXTURE)
    await storage.upsertCharacter({ id: 'char-a', source: 'manual', createdAt: '', updatedAt: '', card: normalizeCard({ name: 'Alice' }) })
    const noCharacter = await json(base, '/tavern/plays/play-a/memory-draft', { method: 'POST', body: {} })
    assert.equal(noCharacter.status, 400)
    assert.equal(noCharacter.body.error, '请选择角色')
    const badStart = await json(base, '/tavern/plays/play-a/memory-draft', {
      method: 'POST', body: { characterId: 'char-a', startMessageId: 3 },
    })
    assert.equal(badStart.status, 400)
    assert.equal(badStart.body.error, '剧情起点无效')
    const draft = await json(base, '/tavern/plays/play-a/memory-draft', {
      method: 'POST', body: { characterId: 'char-a', startMessageId: 'msg-1' },
    })
    assert.equal(draft.status, 200)
    assert.equal(draft.body.text, '草稿')
    assert.deepEqual(runtime.calls.draftCharacterMemory[0], { playId: 'play-a', characterId: 'char-a', startMessageId: 'msg-1' })
    const enterMissing = await json(base, '/tavern/plays/play-a/enter', { method: 'POST', body: { characterId: 'char-a' } })
    assert.equal(enterMissing.status, 400)
    assert.equal(enterMissing.body.error, '需要角色与会话版本')
    const entered = await json(base, '/tavern/plays/play-a/enter', {
      method: 'POST', body: { characterId: 'char-a', expectedUpdatedAt: 'v1' },
    })
    assert.equal(entered.status, 200)
    assert.deepEqual(runtime.calls.enterCharacter[0], { playId: 'play-a', characterId: 'char-a', expectedUpdatedAt: 'v1' })
    const emptySend = await json(base, '/tavern/plays/play-a/group-send', { method: 'POST', body: { text: '   ' } })
    assert.equal(emptySend.status, 400)
    assert.equal(emptySend.body.error, '消息不能为空')
    const sent = await json(base, '/tavern/plays/play-a/group-send', { method: 'POST', body: { text: '大家好' } })
    assert.equal(sent.status, 200)
    assert.deepEqual(sent.body, { ok: true })
    assert.deepEqual(runtime.calls.sendGroupMessage[0], { playId: 'play-a', text: '大家好' })
  })
})

test('new routes stay behind the host credential fence and the DNS-rebinding fence', async () => {
  await withServer(fakeRuntime(), async ({ base }) => {
    const denied = await json(base, '/tavern/state')
    assert.equal(denied.status, 401)
    assert.equal(denied.body.error, '需要 DSH 会话凭据')
  }, { authorize: () => 401 })
  await withServer(fakeRuntime(), async ({ server }) => {
    const result = await new Promise((resolve, reject) => {
      const req = httpRequest({
        host: '127.0.0.1', port: server.address().port, method: 'POST',
        path: '/tavern/player-profiles',
        headers: { host: 'evil.example', 'content-type': 'application/json' },
      }, res => {
        let data = ''
        res.on('data', chunk => { data += chunk })
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }))
      })
      req.on('error', reject)
      req.end(JSON.stringify({ name: 'x', description: '' }))
    })
    assert.equal(result.status, 403)
    assert.match(result.body.error, /DNS rebinding/)
  })
})
