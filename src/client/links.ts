export function normalizeLink(value: string): string {
  const trimmed = value.trim()

  if (/^[a-z][a-z\d+.-]*:/i.test(trimmed)) {
    return trimmed
  }

  return `https://${trimmed}`
}

export function isSafeLink(value: string): boolean {
  try {
    const protocol = new URL(normalizeLink(value)).protocol
    return protocol === 'http:' || protocol === 'https:' || protocol === 'mailto:'
  } catch {
    return false
  }
}
