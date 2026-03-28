/**
 * Network utility functions for IP address classification and display.
 */

/** Parse an IPv4 address string into 4 octets. Returns null if invalid. */
function parseIPv4(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null

  const octets: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const n = parseInt(part, 10)
    if (n < 0 || n > 255) return null
    octets.push(n)
  }

  return octets as [number, number, number, number]
}

/**
 * Expand a full IPv6 address to 8 groups of 16-bit hex values.
 * Returns null if the address is invalid.
 */
function expandIPv6(ip: string): number[] | null {
  // Handle IPv4-mapped IPv6 — e.g. ::ffff:10.0.0.1
  const v4MappedMatch = ip.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i)
  if (v4MappedMatch) {
    const v4 = parseIPv4(v4MappedMatch[1])
    if (!v4) return null
    // Represent as 8 groups: 0:0:0:0:0:ffff:high:low
    return [0, 0, 0, 0, 0, 0xffff, (v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]]
  }

  let halves = ip.split('::')
  if (halves.length > 2) return null // Only one :: allowed

  const parseGroups = (s: string): number[] | null => {
    if (s === '') return []
    const parts = s.split(':')
    const result: number[] = []
    for (const part of parts) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(part)) return null
      result.push(parseInt(part, 16))
    }
    return result
  }

  if (halves.length === 2) {
    const left = parseGroups(halves[0])
    const right = parseGroups(halves[1])
    if (!left || !right) return null
    const missing = 8 - left.length - right.length
    if (missing < 0) return null
    return [...left, ...new Array(missing).fill(0), ...right]
  }

  // No :: present — must be exactly 8 groups
  const groups = parseGroups(ip)
  if (!groups || groups.length !== 8) return null
  return groups
}

/**
 * Extract the IPv4 octets from any address (plain IPv4 or IPv4-mapped IPv6).
 * Returns null if the address is not an IPv4 address.
 */
function extractIPv4(ip: string): [number, number, number, number] | null {
  const direct = parseIPv4(ip)
  if (direct) return direct

  // Try IPv4-mapped IPv6
  const v4MappedMatch = ip.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i)
  if (v4MappedMatch) {
    return parseIPv4(v4MappedMatch[1])
  }

  return null
}

/**
 * Check if an IP address is in RFC 1918 private ranges.
 * Covers: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
 */
export function isPrivateIP(ip: string): boolean {
  const octets = extractIPv4(ip)
  if (!octets) return false

  const [a, b] = octets

  // 10.0.0.0/8
  if (a === 10) return true
  // 172.16.0.0/12 — 172.16.x.x through 172.31.x.x
  if (a === 172 && b >= 16 && b <= 31) return true
  // 192.168.0.0/16
  if (a === 192 && b === 168) return true

  return false
}

/**
 * Check if an IP address is a loopback address.
 * Covers: 127.0.0.0/8, ::1
 */
export function isLoopbackIP(ip: string): boolean {
  // IPv6 loopback
  const v6 = expandIPv6(ip)
  if (v6) {
    // ::1 → all zeros except last group is 1
    const isV6Loopback =
      v6[0] === 0 &&
      v6[1] === 0 &&
      v6[2] === 0 &&
      v6[3] === 0 &&
      v6[4] === 0 &&
      v6[5] === 0 &&
      v6[6] === 0 &&
      v6[7] === 1
    if (isV6Loopback) return true
  }

  // IPv4 loopback: 127.0.0.0/8
  const octets = extractIPv4(ip)
  if (octets && octets[0] === 127) return true

  return false
}

/**
 * Check if an IP address is a link-local address.
 * Covers: 169.254.0.0/16, fe80::/10
 */
export function isLinkLocalIP(ip: string): boolean {
  // IPv6 link-local: fe80::/10 — first 10 bits are 1111111010
  const v6 = expandIPv6(ip)
  if (v6) {
    // fe80::/10 means first group's top 10 bits = 0xfe80 >> 6 = 0x03fa
    // Simpler: (group0 & 0xffc0) === 0xfe80
    if ((v6[0] & 0xffc0) === 0xfe80) return true
  }

  // IPv4 link-local: 169.254.0.0/16
  const octets = extractIPv4(ip)
  if (octets && octets[0] === 169 && octets[1] === 254) return true

  return false
}

/**
 * Get a human-friendly label for special IP addresses.
 * Returns null for public IPs.
 */
export function getIPLabel(ip: string): 'LAN' | 'Loopback' | 'Link-Local' | null {
  if (isLoopbackIP(ip)) return 'Loopback'
  if (isLinkLocalIP(ip)) return 'Link-Local'
  if (isPrivateIP(ip)) return 'LAN'
  return null
}

/**
 * Get Tailwind badge color classes for an IP label.
 * Returns classes suitable for a small badge/pill element.
 */
export function getIPLabelColor(label: string): string {
  switch (label) {
    case 'LAN':
      return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
    case 'Loopback':
      return 'bg-slate-100 text-slate-600 dark:bg-slate-700/40 dark:text-slate-400'
    case 'Link-Local':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
    default:
      return 'bg-slate-100 text-slate-600 dark:bg-slate-700/40 dark:text-slate-400'
  }
}
