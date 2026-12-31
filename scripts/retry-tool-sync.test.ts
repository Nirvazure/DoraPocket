import assert from 'node:assert/strict'
import test from 'node:test'
import { runCli, retryToolSync } from './retry-tool-sync'

const config = {
  DATABASE_URL: 'postgresql://example',
  QWEN_API_KEY: 'qwen-key',
}

test('retries embedding synchronization for one active tool', async () => {
  const synced: string[] = []
  const result = await retryToolSync(['--tool-id', 'tool-1'], {
    env: config,
    findTool: async (id) => ({ id, status: 'active' }),
    syncEmbedding: async (id) => {
      synced.push(id)
      return true
    },
  })
  assert.deepEqual(synced, ['tool-1'])
  assert.deepEqual(result, { toolId: 'tool-1', embeddingSynced: true })
})

test('missing ID, configuration, missing tool and inactive tool fail before synchronization', async () => {
  let calls = 0
  const syncEmbedding = async () => {
    calls += 1
    return false
  }
  await assert.rejects(retryToolSync([], { env: config, syncEmbedding }), /--tool-id/)
  for (const name of Object.keys(config)) {
    const env = { ...config, [name]: '' }
    await assert.rejects(
      retryToolSync(['--tool-id', 'tool-1'], { env, syncEmbedding }),
      new RegExp(name),
    )
  }
  await assert.rejects(
    retryToolSync(['--tool-id', 'tool-1'], {
      env: config,
      findTool: async () => null,
      syncEmbedding,
    }),
    /not found/,
  )
  await assert.rejects(
    retryToolSync(['--tool-id', 'tool-1'], {
      env: config,
      findTool: async () => ({ id: 'tool-1', status: 'inactive' }),
      syncEmbedding,
    }),
    /not active/,
  )
  assert.equal(calls, 0)
})

test('sync errors produce a nonzero CLI exit code', async () => {
  const errors: string[] = []
  const exitCode = await runCli(
    ['--tool-id', 'tool-1'],
    {
      env: config,
      findTool: async () => ({ id: 'tool-1', status: 'active' }),
      syncEmbedding: async () => {
        throw new Error('provider unavailable')
      },
    },
    { info: () => undefined, error: (message) => errors.push(message) },
  )
  assert.equal(exitCode, 1)
  assert.match(errors[0], /provider unavailable/)
})

test('successful CLI retry returns zero and reports the tool ID', async () => {
  const messages: string[] = []
  const exitCode = await runCli(
    ['--tool-id', 'tool-1'],
    {
      env: config,
      findTool: async () => ({ id: 'tool-1', status: 'active' }),
      syncEmbedding: async () => true,
    },
    { info: (message) => messages.push(message), error: () => undefined },
  )
  assert.equal(exitCode, 0)
  assert.deepEqual(JSON.parse(messages[0]), {
    toolId: 'tool-1',
    embeddingSynced: true,
  })
})
