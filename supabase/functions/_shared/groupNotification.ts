/**
 * What a group-message notification says. By default it is discreet — no
 * group name, no names, no message text — because it can appear on a lock
 * screen. People can choose to see the text in Settings.
 */
export interface GroupNotificationInput {
  messageId: string
  roomName: string
  authorName: string
  body: string
  /** The recipient chose "Show message text" on this device. */
  preview: boolean
  /** The message replies to one of the recipient's own messages. */
  replyToYou: boolean
  /** A shared milestone; `body` is "reached 30 days of freedom". */
  milestone?: boolean
}

export interface GroupNotification {
  title: string
  body: string
  url: string
  /** A newer notification with the same tag replaces the older one on the phone. */
  tag: string
  /**
   * Whether same-tag notifications stack into a count. Only notifications
   * with `stack` wording should set this: app versions installed before
   * Nov 28, 2026 read `discreet: true` as "N new messages in your group".
   */
  discreet: boolean
  /** Wording when several stack under one tag; "{n}" is the count. */
  stack?: string
}

const MAX_BODY = 140

export function groupNotification(n: GroupNotificationInput): GroupNotification {
  if (!n.preview) {
    return {
      title: 'AMP',
      body: n.replyToYou ? 'Someone replied to you in your group' : 'New message in your group',
      url: '/group',
      tag: 'amp-group',
      discreet: true,
      stack: '{n} new messages in your group',
    }
  }
  if (n.milestone) {
    return {
      title: n.roomName,
      body: `🎉 ${n.authorName} ${n.body}. Celebrate with them!`,
      url: '/group',
      tag: `amp-group-${n.messageId}`,
      discreet: false,
    }
  }
  const text = n.body.replace(/\s+/g, ' ').trim()
  const short = text.length > MAX_BODY ? `${text.slice(0, MAX_BODY - 1).trimEnd()}…` : text
  return {
    title: n.roomName,
    body: `${n.authorName}${n.replyToYou ? ' replied to you' : ''}: ${short}`,
    url: '/group',
    tag: `amp-group-${n.messageId}`,
    discreet: false,
  }
}

/** To moderators: someone asked to join a group. */
export function joinRequestNotification(n: {
  name: string
  roomName: string
  preview: boolean
}): GroupNotification {
  return n.preview
    ? {
        title: 'New request to join',
        body: `${n.name} asked to join ${n.roomName}.`,
        url: '/moderators',
        tag: 'amp-leaders',
        discreet: false,
        stack: '{n} people are waiting to join a group',
      }
    : {
        title: 'AMP',
        body: 'Someone asked to join a group',
        url: '/moderators',
        tag: 'amp-leaders',
        discreet: true,
        stack: '{n} people are waiting to join a group',
      }
}

/** To the person: a moderator approved their request. */
export function welcomeNotification(n: { roomName: string; preview: boolean }): GroupNotification {
  return {
    title: n.preview ? n.roomName : 'AMP',
    body: n.preview
      ? 'A moderator approved your request. Welcome to the group!'
      : 'You’re in! A moderator welcomed you into your group.',
    url: '/group',
    tag: 'amp-welcome',
    discreet: false,
  }
}

/** "starts in 1 hour", "starts in 2 days", "is starting now". */
export function startsIn(minutes: number): string {
  if (minutes <= 0) return 'is starting now'
  if (minutes % 10080 === 0) return `starts in ${minutes / 10080} ${minutes === 10080 ? 'week' : 'weeks'}`
  if (minutes % 1440 === 0) return `starts in ${minutes / 1440} ${minutes === 1440 ? 'day' : 'days'}`
  if (minutes % 60 === 0) return `starts in ${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}`
  return `starts in ${minutes} minutes`
}

/** A meeting reminder. Discreet by default: the meeting's name can be revealing. */
export function eventReminderNotification(n: {
  eventId: string
  title: string
  minutes: number
  preview: boolean
  /** When this date of the meeting starts; tapping opens that meeting. */
  startsAt?: string | null
}): GroupNotification {
  const when = startsIn(n.minutes)
  const at = n.startsAt ? new Date(n.startsAt).getTime() : NaN
  const url = Number.isFinite(at) ? `/calendar?event=${encodeURIComponent(n.eventId)}&at=${at}` : '/calendar'
  return n.preview
    ? {
        title: n.title,
        body: when === 'is starting now' ? 'Starting now' : `${when[0]!.toUpperCase()}${when.slice(1)}`,
        url,
        tag: `amp-event-${n.eventId}`,
        discreet: false,
      }
    : {
        title: 'AMP',
        body: `A meeting ${when}`,
        url,
        tag: `amp-event-${n.eventId}`,
        discreet: false,
      }
}

/**
 * The daily check-in reminder. Lock-screen text stays discreet (no mention of
 * addiction or recovery), and matches the reminders the phone apps schedule.
 */
export const CHECKIN_REMINDERS = [
  'Pause and check your heart.',
  'Take a moment to breathe.',
  'You are not alone.',
  'How are you, really? Take a moment to check in.',
  'One day at a time. One step at a time.',
] as const

export function checkinReminderNotification(now: Date = new Date()): GroupNotification {
  const day = Math.floor(now.getTime() / 86_400_000)
  return {
    title: 'AMP',
    body: CHECKIN_REMINDERS[day % CHECKIN_REMINDERS.length]!,
    url: '/check-in',
    tag: 'amp-checkin',
    discreet: false,
  }
}
