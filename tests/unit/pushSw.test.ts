import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  checkinReminderNotification,
  eventReminderNotification,
  groupNotification,
  joinRequestNotification,
  welcomeNotification,
} from '../../supabase/functions/_shared/groupNotification'

/**
 * Runs the service worker's push handler against a stand-in service worker,
 * with the notifications the server really sends, to check what shows on the
 * phone. Both the current public/push-sw.js and the version phones installed
 * before Nov 28, 2026 (which may still be running it) must show them right.
 */
type Shown = { title: string; body: string; tag: string; data: { url: string; count: number } }

const versions = [
  ['the current app', readFileSync(join(process.cwd(), 'public/push-sw.js'), 'utf8')],
  [
    'the app installed before Nov 28',
    readFileSync(join(process.cwd(), 'tests/fixtures/push-sw-before-2026-11-28.js'), 'utf8'),
  ],
] as const

function phone(source: string) {
  let shown: Shown[] = []
  let badge = 0
  const handlers: Record<string, (event: unknown) => void> = {}
  const sw = {
    addEventListener: (type: string, fn: (event: unknown) => void) => (handlers[type] = fn),
    location: { origin: 'https://amp.example' },
    navigator: {
      setAppBadge: async (n: number) => void (badge = n),
      clearAppBadge: async () => void (badge = 0),
    },
    clients: { matchAll: async () => [], openWindow: async () => null },
    registration: {
      // Like the phone: one notification per tag; a new one replaces it.
      getNotifications: async (filter?: { tag?: string }) =>
        shown.filter((n) => !filter?.tag || n.tag === filter.tag),
      showNotification: async (title: string, options: Omit<Shown, 'title'>) => {
        shown = [...shown.filter((n) => n.tag !== options.tag), { title, ...options }]
      },
    },
  }
  new Function('self', source)(sw)
  return {
    badge: () => badge,
    dismiss: (tag: string) => void (shown = shown.filter((n) => n.tag !== tag)),
    shown: () => shown,
    body: (tag: string) => shown.find((n) => n.tag === tag)?.body,
    push: async (payload: object) => {
      let done: Promise<unknown> = Promise.resolve()
      handlers.push!({ data: { json: () => payload }, waitUntil: (p: Promise<unknown>) => (done = p) })
      await done
    },
  }
}

const message = {
  messageId: 'm1',
  roomName: 'Men in Recovery',
  authorName: 'Mark T.',
  body: 'Hello',
  preview: false,
  replyToYou: false,
}

describe.each(versions)('notifications on the phone with %s', (_name, source) => {
  it('shows a check-in reminder as a reminder, even when yesterday’s is still there', async () => {
    const p = phone(source)
    await p.push(checkinReminderNotification(new Date('2026-11-27T02:00:00Z')))
    await p.push(checkinReminderNotification(new Date('2026-11-28T02:00:00Z')))
    expect(p.shown()).toHaveLength(1)
    expect(p.body('amp-checkin')).toBe(checkinReminderNotification(new Date('2026-11-28T02:00:00Z')).body)
    expect(p.body('amp-checkin')).not.toMatch(/messages/)
  })

  it('keeps a second reminder for the same meeting about the meeting', async () => {
    const p = phone(source)
    const reminder = (minutes: number) =>
      eventReminderNotification({ eventId: 'e1', title: 'Tuesday Group', minutes, preview: false })
    await p.push(reminder(1440))
    await p.push(reminder(60))
    expect(p.body('amp-event-e1')).toBe('A meeting starts in 1 hour')
  })

  it('keeps the welcome as a welcome', async () => {
    const p = phone(source)
    const welcome = welcomeNotification({ roomName: 'Men in Recovery', preview: false })
    await p.push(welcome)
    await p.push(welcome)
    expect(p.body('amp-welcome')).toBe(welcome.body)
  })

  it('still stacks group messages and join requests into a count, apart from reminders', async () => {
    const p = phone(source)
    await p.push(checkinReminderNotification(new Date('2026-11-28T02:00:00Z')))
    for (let i = 0; i < 3; i++) await p.push(groupNotification(message))
    const request = joinRequestNotification({ name: 'Ben T.', roomName: 'Men in Recovery', preview: false })
    await p.push(request)
    await p.push(request)
    expect(p.body('amp-group')).toBe('3 new messages in your group')
    expect(p.body(request.tag)).toBe('2 people are waiting to join a group')
    expect(p.body('amp-checkin')).not.toMatch(/messages/)
  })
})

describe('the number on the app icon', () => {
  const current = versions[0][1]

  it('counts what is waiting in AMP, not check-in reminders', async () => {
    const p = phone(current)
    await p.push(checkinReminderNotification(new Date('2026-11-28T02:00:00Z')))
    expect(p.badge()).toBe(0)
    await p.push(groupNotification(message))
    await p.push(groupNotification(message))
    expect(p.badge()).toBe(2)
    await p.push(checkinReminderNotification(new Date('2026-11-29T02:00:00Z')))
    expect(p.badge()).toBe(2)
  })

  it('drops back once those notifications are gone', async () => {
    const p = phone(current)
    await p.push(groupNotification(message))
    p.dismiss('amp-group')
    await p.push(checkinReminderNotification(new Date('2026-11-30T02:00:00Z')))
    expect(p.badge()).toBe(0)
  })
})
