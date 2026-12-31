import 'server-only'

import decodeIco from 'decode-ico'
import sharp from 'sharp'
import { siteIconSchema } from '@/shared/site-metadata'

const limits = { limitInputPixels: 2048 * 2048 }
const prefix = 'data:image/webp;base64,'

function decodeImage(bytes: Buffer) {
  if (bytes.readUInt32LE(0) !== 0x10000) return sharp(bytes, limits)
  // decode-ico decodes every entry, including DIB frames, before sharp's limits apply.
  const count = bytes.readUInt16LE(4)
  if (!count || count > 16) throw new Error('图标帧数异常')
  for (let i = 0; i < count; i++) {
    const entry = 6 + 16 * i
    const offset = bytes.readUInt32LE(entry + 12)
    const size = bytes.readUInt32LE(entry + 8)
    if (offset < 6 + 16 * count || size < 36 || offset + size > bytes.length)
      throw new Error('图标帧不完整')
    if (
      !bytes.subarray(offset, offset + 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
      (bytes.readUInt32LE(offset + 4) > 256 || bytes.readUInt32LE(offset + 8) > 512)
    )
      throw new Error('图标尺寸过大')
  }
  const [frame] = decodeIco(bytes).sort((a, b) => b.width - a.width)
  return frame.type === 'png'
    ? sharp(frame.data, limits)
    : sharp(Buffer.from(frame.data), {
        raw: { width: frame.width, height: frame.height, channels: 4 },
      })
}

export async function convertSiteIcon(bytes: Buffer) {
  const image = decodeImage(bytes)
  const webp = await image
    .timeout({ seconds: 1 })
    .resize(128, 128, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer()
  return siteIconSchema.parse(prefix + webp.toString('base64'))
}

export async function normalizeSiteIcon(dataUrl: string): Promise<string> {
  const bytes = Buffer.from(siteIconSchema.parse(dataUrl).slice(prefix.length), 'base64')
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP')
    throw new Error('请选择有效的 WebP 图标')
  return convertSiteIcon(bytes)
}
