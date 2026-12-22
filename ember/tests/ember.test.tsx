import { expect, mock, test } from 'claude-code/testing'
import type { On, SessionUsage } from 'claude-code'

const MINUTE = 60_000
const BAND = {
  plugin: 'ember', surface: 'terminal', component: 'AbovePrompt', requestId: 'band',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const
const BESIDE = {
  plugin: 'ember', surface: 'terminal', component: 'BesidePrompt', requestId: 'beside',
  props: { maxColumns: 40, floatRows: 10, floatColumns: 40, isWorking: false, view: {} },
} as const

function engine(on: On, expiresAt: number) {
  const clock = mock.clock(on)
  mock.store(on)
  const sounds: string[] = []
  const usage = {
    startedAt: 0, rateLimits: [],
    promptCache: { isWarm: true, expiresAt, ttl: '1h' },
    context: {
      window: 400_000,
      breakdown: {
        categories: [{ id: 'messages', name: 'Messages', tokens: 158_300, kind: 'used' }, { id: 'skills', name: 'Skills', tokens: 9_900, kind: 'used' }],
        apiUsage: { input_tokens: 3, output_tokens: 1, cache_read_input_tokens: 97, cache_creation_input_tokens: 0 },
      },
    },
  } as unknown as SessionUsage
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.state', (_, e) => ({ status: e.status }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.message', () => ({}))
  on('ui.toast', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'ember' } }))
  on('session.usage', () => ({ value: usage }))
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_ROOT: '/mod' } }))
  on('process.run', (_, e) => {
    sounds.push(e.argv.at(-1)!.split('/').at(-1)!)
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  return { clock, sounds }
}
const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const
const done = { text: 'ok', reason: 'answer', turnId: 't' }

test('the line shows the cache, the reused share and what fills the chat', async ($, on) => {
  const { clock } = engine(on, 38 * MINUTE)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(BAND)
  for (const text of [/38m/, /97%/, /158K/, /9\.9K/]) expect(await ui.find({ type: 'Text', text })).toBeDefined()
})

test('the voice warns once, ten minutes before the cache goes cold', async ($, on) => {
  const { clock, sounds } = engine(on, 60 * MINUTE)
  await $.session.start(start)
  await clock.advance(49 * MINUTE)
  expect(sounds).toEqual([])
  await clock.advance(5 * MINUTE)
  expect(sounds).toEqual(['warning.wav'])
})

test('an answer plays the sound; a helper, a stopped turn and a muted Ember do not', async ($, on) => {
  const { clock, sounds } = engine(on, 60 * MINUTE)
  await $.session.start(start)
  await $.turn.complete(done as never)
  await $.turn.complete({ ...done, agentId: 'a1' } as never)
  await $.turn.complete({ ...done, reason: 'aborted' } as never)
  await clock.settle()
  expect(sounds).toEqual(['done.wav'])

  const ui = await $.ui.mount(BESIDE)
  await ui.pointer({ key: 'dragon', type: 'down', button: 'left', x: 4, y: 1 } as never)
  await $.turn.complete(done as never)
  await clock.settle()
  expect(sounds).toEqual(['done.wav'])
})

test('claude -p stays silent', async ($, on) => {
  const { clock, sounds } = engine(on, 60 * MINUTE)
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  await $.turn.complete(done as never)
  await clock.settle()
  expect(sounds).toEqual([])
})
