import type { AdultRole } from '../types.ts'

export interface AdultApproval {
  name: string
  role: AdultRole
  pledgeAccepted: true
}

export interface AdultRosterEntry {
  id: string
  name: string
  email: string
  role: AdultRole | null
  pledgeAccepted: boolean
  pledgeAcceptedAt: number | null
}

const NAME_MAX = 80

function cleanName(value: unknown) {
  if (typeof value !== 'string') return ''
  return value.trim().replace(/\s+/g, ' ')
}

export function parseAdultApproval(input: unknown): { error: string } | AdultApproval {
  const source = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const name = cleanName(source.name)
  if (!name) return { error: 'Type your name.' }
  if (name.length > NAME_MAX) return { error: 'Keep your name under 80 characters.' }
  if (source.role !== 'teacher' && source.role !== 'parent') {
    return { error: 'Choose teacher at Box Elder Middle School, or parent of a child there.' }
  }
  if (source.pledgeAccepted !== true) {
    return { error: 'Agree that you will not share the book titles, even with your own children.' }
  }
  return { name, role: source.role, pledgeAccepted: true }
}

export function adultRosterEntry(id: string, data: unknown): AdultRosterEntry {
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const name = cleanName(record.name)
  const email = typeof record.email === 'string' ? record.email.trim() : ''
  const role = record.role === 'teacher' || record.role === 'parent' ? record.role : null
  const pledgeAcceptedAt =
    typeof record.pledgeAcceptedAt === 'number' && Number.isFinite(record.pledgeAcceptedAt)
      ? record.pledgeAcceptedAt
      : null
  return {
    id,
    name: name || 'Adult reader',
    email,
    role,
    pledgeAccepted: record.pledgeAccepted === true,
    pledgeAcceptedAt,
  }
}

export function compareAdultReaders(a: AdultRosterEntry, b: AdultRosterEntry) {
  const byName = a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
  if (byName !== 0) return byName
  return a.email.localeCompare(b.email, 'en', { sensitivity: 'base' })
}
