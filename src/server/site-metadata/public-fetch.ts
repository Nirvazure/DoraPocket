import 'server-only'

import { lookup } from 'node:dns'
import { get as httpGet, type IncomingMessage } from 'node:http'
import { get as httpsGet } from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'

// Only global unicast addresses. Exclude special-purpose ranges and transition mechanisms.
const reserved = new BlockList()
for (const cidr of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
  '2001::/23',
  '2001:db8::/32',
  '2002::/16',
  '3fff::/20',
]) {
  const [address, bits] = cidr.split('/')
  reserved.addSubnet(address, Number(bits), address.includes(':') ? 'ipv6' : 'ipv4')
}

export function isPublicAddress(ip: string) {
  if (isIP(ip) === 4) return !reserved.check(ip, 'ipv4')
  return isIP(ip) === 6 && /^[23][0-9a-f]{3}:/i.test(ip) && !reserved.check(ip, 'ipv6')
}

export function validateTarget(url: URL) {
  const host = url.hostname.replace(/\.$/, '')
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    !host.includes('.') ||
    host.includes(':') ||
    isIP(host) ||
    /\.(localhost|local|internal|lan|home|arpa|onion)$/.test(host) ||
    url.href.length > 4096
  ) {
    throw new Error('不支持该预览地址')
  }
}

// Supply the checked DNS results directly to the socket. Preserve the URL host for TLS and Host.
const publicLookup: LookupFunction = (host, options, callback) => {
  lookup(host, { all: true }, (error, addresses) => {
    if (error || !addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
      callback(new Error('无法解析公开地址'), '')
      return
    }
    if (options.all) callback(null, addresses)
    else callback(null, addresses[0].address, addresses[0].family)
  })
}

type Kind = 'html' | 'icon'

function connect(url: URL, kind: Kind, signal: AbortSignal) {
  validateTarget(url)
  const get = url.protocol === 'https:' ? httpsGet : httpGet
  return new Promise<IncomingMessage>((resolve, reject) => {
    get(
      url,
      {
        agent: false,
        lookup: publicLookup,
        signal,
        headers: {
          'User-Agent': 'DoraPocket/1.0',
          'Accept-Encoding': 'identity',
          Accept: kind === 'html' ? 'text/html,application/xhtml+xml' : 'image/*',
        },
      },
      resolve,
    ).once('error', reject)
  })
}

export async function fetchPublic(url: URL, kind: Kind, signal: AbortSignal) {
  const max = kind === 'html' ? 128 * 1024 : 512 * 1024
  for (let hop = 0; hop <= 2; hop++) {
    signal.throwIfAborted()
    const response = await connect(url, kind, signal)
    try {
      const status = response.statusCode
      const headers = response.headers
      if (status && [301, 302, 303, 307, 308].includes(status) && headers.location) {
        url = new URL(headers.location, url)
        continue
      }
      const contentType = headers['content-type']?.toLowerCase() ?? ''
      const valid =
        kind === 'html'
          ? /^(text\/html|application\/xhtml\+xml)\b/.test(contentType)
          : contentType.startsWith('image/') || contentType.startsWith('application/octet-stream')
      if (status !== 200 || !valid || (kind === 'icon' && Number(headers['content-length']) > max))
        throw new Error('无法获取网页或图标')
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of response) {
        if (!Buffer.isBuffer(chunk)) throw new Error('网页格式不正确')
        if (kind === 'icon' && size + chunk.length > max) throw new Error('图标过大')
        chunks.push(chunk.subarray(0, max - size))
        size += chunk.length
        if (kind === 'html' && (size >= max || chunk.includes('</head>'))) break
      }
      return { url, bytes: Buffer.concat(chunks), contentType }
    } finally {
      response.destroy()
    }
  }
  throw new Error('网页跳转次数过多')
}
