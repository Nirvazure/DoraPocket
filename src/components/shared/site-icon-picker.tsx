import { useEffect, useEffectEvent, useState } from 'react'
import { Upload } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { ResourceIcon } from './market-tool-icon'

function renderIcon(draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  draw(ctx)
  for (const quality of [0.9, 0.7, 0.5]) {
    const data = canvas.toDataURL('image/webp', quality)
    if (data.startsWith('data:image/webp;base64,') && data.length <= 32023) return data
  }
}

async function localIcon(file: File) {
  if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    return
  const image = await createImageBitmap(file)
  try {
    const scale = 128 / Math.max(image.width, image.height)
    const w = image.width * scale
    const h = image.height * scale
    return renderIcon((ctx) => ctx.drawImage(image, (128 - w) / 2, (128 - h) / 2, w, h))
  } finally {
    image.close()
  }
}

const tile =
  'flex size-12 items-center justify-center rounded-xl border bg-white p-1 focus-visible:outline-primary aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/25'

export function SiteIconPicker({
  name,
  icons,
  value,
  onChange,
}: {
  name: string
  icons: string[]
  value?: string
  onChange: (value?: string) => void
}) {
  const [file, setFile] = useState<File>()
  const [error, setError] = useState('')
  const [text, setText] = useState<string>()
  const [color, setColor] = useState('#2563eb')
  const [size, setSize] = useState(50)
  const letters =
    text ??
    Array.from(name.trim() || '站')
      .slice(0, 2)
      .join('')
  function choose(data?: string) {
    setFile(undefined)
    setError('')
    setText(undefined)
    onChange(data)
  }
  function customize(label: string, background: string, fontSize: number) {
    const data = renderIcon((ctx) => {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, 128, 128)
      ctx.fillStyle = 'white'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold ' + fontSize + 'px sans-serif'
      ctx.fillText(label.trim() || '站', 64, 66, 118)
    })
    if (!data) return setError('浏览器无法生成此图标，请选择其他图标。')
    choose(data)
    setText(label)
    setColor(background)
    setSize(fontSize)
  }
  const onLoaded = useEffectEvent((data?: string) => {
    if (data) choose(data)
    else {
      setFile(undefined)
      setError('请选用 5 MB 以内可读取的 PNG、JPEG 或 WebP 图片。')
    }
  })
  useEffect(() => {
    if (!file) return
    let current = true
    void localIcon(file)
      .catch(() => undefined)
      .then((icon) => {
        if (current) onLoaded(icon)
      })
    return () => {
      current = false
    }
  }, [file])

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium">图标</legend>
      <input type="hidden" name="iconDataUrl" value={value ?? ''} />
      <div className="flex flex-wrap items-center gap-3 text-xs font-normal text-slate-600">
        {icons.map((data, i) => (
          <button
            key={data}
            type="button"
            aria-pressed={value === data}
            className={tile}
            aria-label={'网站图标 ' + (i + 1)}
            onClick={() => choose(data)}
          >
            <ResourceIcon originalLogo={data} className="size-full" />
          </button>
        ))}
        <button
          type="button"
          className={tile}
          aria-label="文字图标"
          aria-pressed={text !== undefined && !!value}
          onClick={() => customize(letters, color, size)}
        >
          <span
            className="flex size-full items-center justify-center rounded-lg font-bold text-white"
            style={{ background: color }}
          >
            {text !== undefined && value ? (
              <ResourceIcon originalLogo={value} className="size-full rounded-lg" />
            ) : (
              letters
            )}
          </span>
        </button>
        <label className="relative flex h-12 cursor-pointer items-center gap-1.5 rounded-xl border border-dashed px-2 focus-within:ring-2 focus-within:ring-primary">
          {value && text === undefined && !icons.includes(value) ? (
            <ResourceIcon originalLogo={value} className="size-9" />
          ) : (
            <Upload className="size-4" />
          )}
          {file ? '处理中…' : '本地图标'}
          <input
            className="sr-only"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              setFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        {value && (
          <button className="hover:text-primary" type="button" onClick={() => choose()}>
            恢复默认
          </button>
        )}
      </div>
      {text !== undefined && value && (
        <div className="flex items-center gap-3">
          <Input
            className="h-9 w-24 rounded-lg"
            aria-label="图标文字"
            value={text}
            maxLength={4}
            onChange={(e) => customize(e.target.value, color, size)}
          />
          <input
            className="h-9 w-10 cursor-pointer"
            aria-label="背景颜色"
            type="color"
            value={color}
            onChange={(e) => customize(letters, e.target.value, size)}
          />
          <input
            className="min-w-0 flex-1 accent-primary"
            aria-label="图标字号"
            type="range"
            min={30}
            max={86}
            value={size}
            onChange={(e) => customize(letters, color, e.target.valueAsNumber)}
          />
        </div>
      )}
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}
