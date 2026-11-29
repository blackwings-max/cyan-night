import { expect, mock, test } from 'claude-code/testing'
import type { On, RenderSurface } from 'claude-code'

const NO_CLIENT = 'no attached desktop or mobile client'

/** Svět, kde se dá měnit, zda téma jde vykreslit a které aplikace jsou připojené. */
const world = (on: On, drawn: { now: boolean; reason: string }, surfaces: { now: RenderSurface[] }, placed: { now: boolean }) => {
  const calls = { theme: 0, open: 0, status: [] as (string | undefined)[] }
  mock.store(on)
  mock.env(on, { CYAN_NIGHT_LANG: 'cs' })
  on('theme.set', () => {
    calls.theme++

    return { value: drawn.now ? { isDrawn: true, requestId: 'look' } : { isDrawn: false, reason: drawn.reason } }
  })
  on('session.surfaces', () => ({ value: surfaces.now }))
  on('ui.status', (_, e) => {
    calls.status.push(e.text)

    return { value: undefined }
  })
  on('ui.open', () => {
    calls.open++

    return { value: placed.now ? { isPlaced: true } : { isPlaced: false, reason: NO_CLIENT } }
  })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000, tokens: 0, percent: 0 }, rateLimits: [], cost: { usd: 0 } },
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))

  return calls
}

test('start bez aplikace: žádná visící hláška, téma a panel se dodělají při připojení', async ($, on) => {
  const drawn = { now: false, reason: NO_CLIENT }
  const surfaces = { now: [] as RenderSurface[] }
  const placed = { now: false }
  const calls = world(on, drawn, surfaces, placed)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(calls.theme).toBe(1)
  expect(calls.status.at(-1)).toBe(undefined)

  drawn.now = true
  surfaces.now = ['desktop']
  placed.now = true
  await $.session.attach({ surface: 'desktop', clientId: 'desktop:default' })

  expect(calls.theme).toBe(2)
  expect(calls.open).toBe(2)
  expect(calls.status.at(-1)).toBe(undefined)
  expect(calls.status.includes(NO_CLIENT)).toBe(false)
})

test('připojená aplikace téma nevykreslí: hláška zůstane, dokud se téma nepovede', async ($, on) => {
  const drawn = { now: false, reason: 'surface draws no theme' }
  const surfaces = { now: ['desktop'] as RenderSurface[] }
  const placed = { now: true }
  const calls = world(on, drawn, surfaces, placed)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(calls.status.at(-1)).toBe('surface draws no theme')

  drawn.now = true
  await $.session.attach({ surface: 'mobile', clientId: 'mobile:default' })
  expect(calls.status.at(-1)).toBe(undefined)
})

test('vše vykreslené hned při startu: další připojení nic znovu nenastavuje ani neotevírá', async ($, on) => {
  const calls = world(on, { now: true, reason: '' }, { now: ['desktop'] }, { now: true })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.attach({ surface: 'mobile', clientId: 'mobile:default' })

  expect(calls.theme).toBe(1)
  expect(calls.open).toBe(1)
})
