import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { isPublicAddress, validateTarget } from './public-fetch'
import { parseHead, readSiteMetadata } from './preview'
import { convertSiteIcon, normalizeSiteIcon } from './icon'
import { siteMetadataSchema } from '@/shared/site-metadata'

test('accept a bounded ICO frame and reject invalid dimensions or frame count before decoding', async () => {
  const ico = Buffer.alloc(66)
  ico.writeUInt16LE(1, 2)
  ico.writeUInt16LE(1, 4)
  ico[6] = 1
  ico[7] = 1
  ico.writeUInt32LE(44, 14)
  ico.writeUInt32LE(22, 18)
  ico.writeUInt32LE(40, 22)
  ico.writeUInt32LE(1, 26)
  ico.writeUInt32LE(2, 30)
  ico.writeUInt16LE(32, 36)
  ico[65] = 255
  assert.match(await convertSiteIcon(ico), /^data:image\/webp;base64,/)
  ico.writeUInt32LE(65535, 26)
  await assert.rejects(convertSiteIcon(ico), /尺寸/)
  ico.writeUInt16LE(20, 4)
  await assert.rejects(convertSiteIcon(ico), /帧数/)
})

test('reject non-web, credentialed, internal, literal and nonstandard port targets on every hop', () => {
  for (const value of [
    'file:///etc/hosts',
    'https://user@example.com',
    'http://localhost.',
    'https://foo.local',
    'http://0x7f000001',
    'http://[::1]',
    'http://[::ffff:7f00:1]',
    'https://example.com:8080',
  ])
    assert.throws(() => validateTarget(new URL(value)), value)
  assert.doesNotThrow(() => validateTarget(new URL('https://example.com:443/x')))
  for (const ip of [
    '0.0.0.0',
    '127.0.0.1',
    '10.0.0.1',
    '192.168.1.1',
    '172.16.1.2',
    '100.64.0.1',
    '169.254.169.254',
    '192.0.2.1',
    '198.18.0.1',
    '224.0.0.1',
    '::1',
    '::ffff:10.0.0.1',
    'fe80::1',
    'fc00::1',
    '2001:db8::1',
    '2002:7f00:1::',
    '64:ff9b::1',
  ])
    assert.equal(isPublicAddress(ip), false, ip)
  assert.equal(isPublicAddress('1.1.1.1'), true)
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true)
})

test('prefer Open Graph title, decode entities, resolve icon URLs and ignore scripts', () => {
  const result = parseHead(
    '<head><title>T</title><meta content="江山 &amp; 时序" property="og:title">' +
      '<meta name="description" content="地图&#32; 时间轴">' +
      '<script>"<link rel=icon href=bad.png>"</script>' +
      '<link href="/icon.png" rel="shortcut icon"><link rel="apple-touch-icon" href="big.png">' +
      '<link rel=icon href="/icon.png"><link rel=icon href="javascript:alert(1)"></head>',
    new URL('https://example.com/path/page'),
  )
  assert.equal(result.title, '江山 & 时序')
  assert.equal(result.description, '地图 时间轴')
  assert.deepEqual(result.icons, [
    'https://example.com/path/big.png',
    'https://example.com/icon.png',
    'https://example.com/favicon.ico',
  ])
})

test('return usable text even if images are unavailable and deduplicate re-encoded WebP icons', async () => {
  const png = await sharp({ create: { width: 256, height: 128, channels: 3, background: 'red' } })
    .png()
    .toBuffer()
  const page = Buffer.from(
    '<title>Demo</title><link rel=icon href="/img"><link rel=icon href="/bad">',
  )
  const data = await readSiteMetadata(
    'https://example.com/',
    new AbortController().signal,
    async (url, kind) => {
      if (url.pathname === '/bad') throw new Error('timeout')
      return {
        url,
        bytes: kind === 'html' ? page : Buffer.from(png),
        contentType: kind === 'html' ? 'text/html' : 'image/png',
      }
    },
  )
  assert.equal(data.title, 'Demo')
  assert.equal(data.icons.length, 1)
  assert.equal(siteMetadataSchema.safeParse(data).success, true)
  const icon = await normalizeSiteIcon(data.icons[0])
  assert.equal((await sharp(Buffer.from(icon.split(',')[1], 'base64')).metadata()).width, 128)
  await assert.rejects(normalizeSiteIcon('data:image/webp;base64,' + png.toString('base64')))
  const noIcons = await readSiteMetadata(
    'https://example.com/?token=private#secret',
    new AbortController().signal,
    async (url, kind) => {
      if (kind === 'icon') throw new Error('timeout')
      assert.equal(url.href, 'https://example.com/')
      return { url, bytes: page, contentType: 'text/html' }
    },
  )
  assert.deepEqual(noIcons, { title: 'Demo', description: '', icons: [] })
})
