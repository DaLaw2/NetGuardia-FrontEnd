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

function expandIPv6(ip: string): number[] | null {
  const v4MappedMatch = ip.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i)
  if (v4MappedMatch) {
    const v4 = parseIPv4(v4MappedMatch[1])
    if (!v4) return null
    return [0, 0, 0, 0, 0, 0xffff, (v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]]
  }

  let halves = ip.split('::')
  if (halves.length > 2) return null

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

  const groups = parseGroups(ip)
  if (!groups || groups.length !== 8) return null
  return groups
}

function extractIPv4(ip: string): [number, number, number, number] | null {
  const direct = parseIPv4(ip)
  if (direct) return direct

  const v4MappedMatch = ip.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i)
  if (v4MappedMatch) {
    return parseIPv4(v4MappedMatch[1])
  }

  return null
}

export function isPrivateIP(ip: string): boolean {
  const octets = extractIPv4(ip)
  if (!octets) return false

  const [a, b] = octets

  if (a === 10) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true

  return false
}

export function isLoopbackIP(ip: string): boolean {
  const v6 = expandIPv6(ip)
  if (v6) {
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

  const octets = extractIPv4(ip)
  if (octets && octets[0] === 127) return true

  return false
}

export function isLinkLocalIP(ip: string): boolean {
  const v6 = expandIPv6(ip)
  if (v6) {
    if ((v6[0] & 0xffc0) === 0xfe80) return true
  }

  const octets = extractIPv4(ip)
  if (octets && octets[0] === 169 && octets[1] === 254) return true

  return false
}

export function getIPLabel(ip: string): 'LAN' | 'Loopback' | 'Link-Local' | null {
  if (isLoopbackIP(ip)) return 'Loopback'
  if (isLinkLocalIP(ip)) return 'Link-Local'
  if (isPrivateIP(ip)) return 'LAN'
  return null
}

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
