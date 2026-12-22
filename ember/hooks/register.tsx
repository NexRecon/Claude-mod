import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionPromptCache } from 'claude-code'

import type { Mood, View } from '../types'
import { COLUMNS } from './sprite'

const VOLUME = '0.69'
const MINUTE = 60_000
const SLEEP_AFTER = 5 * MINUTE
const C = { cyan: '#00f0ff', magenta: '#ff2bd6', violet: '#9d7bff', green: '#39ff88', yellow: '#ffd23f', red: '#ff3860', dim: '#7f879d', track: '#2a3042', text: '#dfe3ee' }
const PART_COLORS = [C.cyan, C.magenta, C.violet, C.yellow]

const EMPTY: View = { mood: 'idle', isMuted: false, isHidden: false, cacheLeft: null, cacheTotal: 60, reused: null, parts: [] }
const view = atom({ plugin: 'ember', key: 'view' } as const, EMPTY)

const short = (n: number) => (n < 9950 ? `${(n / 1000).toFixed(1)}K` : `${Math.round(n / 1000)}K`)
/** Ten minutes on a one hour cache, one minute on a five minute cache. */
const warnAt = (total: number) => (total >= 60 ? 10 : 1)

let isLive = false
let status: 'busy' | 'waiting' | 'idle' = 'idle'
let lastActive = 0
let flash: { mood: Mood; until: number } | undefined
let warnedFor: number | undefined
let ticker: { cancel: () => void } | undefined

async function patch($: EngineInterface, change: Partial<View>) {
  const now = await read($, view)
  if (JSON.stringify({ ...now, ...change }) !== JSON.stringify(now)) await update($, view, v => ({ ...v, ...change }))
}

async function play($: EngineInterface, sound: 'done' | 'warning') {
  if (!isLive || (await $.store.get('muted'))) return
  const { CLAUDE_PLUGIN_ROOT } = await $.process.hookEnv()
  // $.audio.play is silent in a Linux terminal, so this starts the system's own player.
  await $.process.run(['pw-play', '--volume', VOLUME, `${CLAUDE_PLUGIN_ROOT}/sounds/${sound}.wav`])
}
const playSoon = ($: EngineInterface, sound: 'done' | 'warning') =>
  void play($, sound).catch(error => $.ui.log(`ember: no sound: ${error}`, { to: 'debug' }))

async function settle($: EngineInterface) {
  const now = await $.clock.now()
  const { cacheLeft, cacheTotal } = await read($, view)
  const isCooling = cacheLeft !== null && cacheLeft > 0 && cacheLeft <= warnAt(cacheTotal)
  const mood: Mood =
    flash && now < flash.until ? flash.mood
    : status === 'waiting' ? 'alert'
    : status === 'busy' ? 'work'
    : isCooling ? 'alert'
    : now - lastActive > SLEEP_AFTER ? 'sleep'
    : 'idle'
  await patch($, { mood })
}

async function show($: EngineInterface, mood: Mood, ms: number) {
  flash = { mood, until: (await $.clock.now()) + ms }
  await settle($)
  $.clock.after(ms + 50, () => settle($))
}

async function setCache($: EngineInterface, cache: SessionPromptCache | undefined) {
  if (!cache) return
  const left = cache.expiresAt === undefined ? 0 : Math.max(0, Math.ceil((cache.expiresAt - (await $.clock.now())) / MINUTE))
  const total = cache.ttl === '1h' ? 60 : 5
  await patch($, { cacheLeft: left, cacheTotal: total })

  if (status === 'idle' && left > 0 && left <= warnAt(total) && warnedFor !== cache.expiresAt) {
    warnedFor = cache.expiresAt
    $.ui.toast(`Cache goes cold in ${left}m`)
    playSoon($, 'warning')
  }
}

async function measure($: EngineInterface) {
  const { context, promptCache } = await $.session.usage({ breakdown: 'summary' })
  await setCache($, promptCache)
  const b = context.breakdown
  if (!b) return
  const sum = (...ids: string[]) => b.categories.filter(c => ids.includes(c.id ?? '')).reduce((n, c) => n + c.tokens, 0)
  const u = b.apiUsage
  const input = u ? u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens : 0
  await patch($, {
    reused: u && input > 0 ? Math.round((100 * u.cache_read_input_tokens) / input) : null,
    parts: [
      { name: 'Messages', tokens: sum('messages') },
      { name: 'Skills list', tokens: sum('skills') },
      { name: 'Tools', tokens: sum('system_tools', 'mcp_tools') },
      { name: 'Helper agents', tokens: sum('custom_agents') },
    ],
  })
}

async function toggleMute($: EngineInterface) {
  const isMuted = !(await $.store.get('muted'))
  await $.store.set('muted', isMuted)
  await patch($, { isMuted })
  return isMuted ? 'mmph! Ember is muted.' : 'Ember can make sounds again.'
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    isLive = e.isInteractive
    lastActive = await $.clock.now()
    await patch($, { isMuted: Boolean(await $.store.get('muted')), isHidden: Boolean(await $.store.get('hidden')) })
    await $.command.register({ name: 'ember', description: 'Mute or hide Ember the dragon', argumentHint: 'mute | hide' })
    if (isLive) {
      ticker?.cancel()
      ticker = $.clock.every(15_000, async () => {
        await setCache($, (await $.session.usage()).promptCache)
        await settle($)
      })
      void measure($).catch(error => $.ui.log(`ember: ${error}`, { to: 'debug' }))
    }
    return started
  })

  on('command.run', { command: 'ember' }, async ($, e) => {
    const word = (e.args ?? '').trim().toLowerCase()
    if (word === 'mute') return { text: await toggleMute($) }
    if (word === 'hide') {
      const isHidden = !(await $.store.get('hidden'))
      await $.store.set('hidden', isHidden)
      await patch($, { isHidden })
      return { text: isHidden ? 'Ember is hidden. /ember hide brings it back.' : 'Ember is back.' }
    }
    return { text: '/ember mute turns all sounds off or on. /ember hide hides or shows the dragon.' }
  })

  on('session.state', async ($, e, next) => {
    status = e.status
    lastActive = await $.clock.now()
    await settle($)
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await measure($)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined && e.reason !== 'aborted') {
      const isAnswer = e.reason === 'answer'
      if (isAnswer) playSoon($, 'done')
      await show($, isAnswer ? 'party' : 'dizzy', 6000)
    }
    return next(e)
  })

  on('ui.message', { element: 'dragon' }, async ($, e, next) => {
    if (e.data === 'mouth') $.ui.toast(await toggleMute($))
    else if (flash?.mood !== 'love' || (await $.clock.now()) >= flash.until) {
      playSoon($, 'done')
      await show($, 'love', 2200)
    }
    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const { mood, isMuted, isHidden } = await read($, view)
    // Under 110 columns the status line needs the room.
    const isNarrow = (e.viewport?.columns ?? 110) < 110
    if (isHidden || isNarrow || e.props.maxColumns < COLUMNS || e.surface !== 'terminal') return next(e)
    const { Client } = $.ui.resolve(e)
    return <Client key="dragon" module="./dragon.tsx" props={{ mood, isMuted }} width={COLUMNS} height={4} />
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const v = await read($, view)
    if (e.props.hasSurvey || (v.cacheLeft === null && v.parts.length === 0)) return next(e)
    const { Box, Text } = $.ui.resolve(e)

    const left = v.cacheLeft
    const tone = left === null ? C.dim : left === 0 ? C.red : left <= warnAt(v.cacheTotal) ? C.yellow : C.green
    const filled = left === null ? 0 : Math.ceil((12 * left) / v.cacheTotal)
    const word = left === null ? 'not sure' : left === 0 ? 'cold' : `${left}m`
    let room = e.props.bodyColumns - 'CACHE '.length - 13 - word.length
    // Whole items only: what does not fit is left out from the end.
    const fits = (width: number) => (room -= width) >= 0

    return (
      <Box>
        <Text color={C.dim}>CACHE </Text>
        <Text color={tone}>{'▌'.repeat(filled)}</Text>
        <Text color={C.track}>{'▌'.repeat(12 - filled)}</Text>
        <Text color={tone} bold> {word}</Text>
        {v.reused !== null && fits(`   Reused ${v.reused}%`.length) && (
          <Text color={C.dim}>
            {'   Reused '}
            <Text color={C.text} bold>{v.reused}%</Text>
          </Text>
        )}
        {v.parts.map(
          (p, i) =>
            fits(`   ■ ${p.name} ${short(p.tokens)}`.length) && (
              <Text color={C.dim}>
                <Text color={PART_COLORS[i]}>{'   ■ '}</Text>
                {p.name} <Text color={C.text}>{short(p.tokens)}</Text>
              </Text>
            ),
        )}
      </Box>
    )
  })
}
