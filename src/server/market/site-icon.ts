import { isSupabaseMarketAssetUrl } from '@/shared/market/market-asset-url'

// Only published hosts with a checked-in favicon. Never send a private URL to an icon provider.
const files = new Map<string, string>([
  ['www.aminer.cn', 'www.aminer.cn.png'],
  ['app.klingai.com', 'app.klingai.com.png'],
  ['tinywow.com', 'tinywow.com.png'],
  ['3d.explorerglobal.cn', '3d.explorerglobal.cn.png'],
  ['3d.hunyuan.tencent.com', '3d.hunyuan.tencent.com.png'],
  ['4gray.github.io', '4gray.github.io.png'],
  ['aisuggests.ai', 'aisuggests.ai.png'],
  ['alvarotrigo.com', 'alvarotrigo.com.png'],
  ['anyway.fm', 'anyway.fm.png'],
  ['app.ayqy.net', 'app.ayqy.net.webp'],
  ['bruno-simon.com', 'bruno-simon.com.png'],
  ['cactusdigitale.com', 'cactusdigitale.com.png'],
  ['cn.vuejs.org', 'cn.vuejs.org.png'],
  ['codewiki.google', 'codewiki.google.png'],
  ['cursor.com', 'cursor.com.png'],
  ['developer.amap.com', 'developer.amap.com.png'],
  ['docs.caveman.so', 'docs.caveman.so.png'],
  ['docs.evermind.ai', 'docs.evermind.ai.png'],
  ['dribbble.com', 'dribbble.com.png'],
  ['emote.agency', 'emote.agency.png'],
  ['excalidraw.com', 'excalidraw.com.png'],
  ['getdesign.md', 'getdesign.md.png'],
  ['github.com', 'github.com.png'],
  ['hellogithub.com', 'hellogithub.com.png'],
  ['hyperframes.studio', 'hyperframes.studio.png'],
  ['inversa.com', 'inversa.com.png'],
  ['jsoncrack.com', 'jsoncrack.com.png'],
  ['koodoreader.com', 'koodoreader.com.png'],
  ['landonorris.com', 'landonorris.com.png'],
  ['learngitbranching.js.org', 'learngitbranching.js.org.png'],
  ['loopsii.com', 'loopsii.com.png'],
  ['minimaxi.com', 'minimaxi.com.ico'],
  ['mockjs.com', 'mockjs.com.png'],
  ['newsnow.busiyi.world', 'newsnow.busiyi.world.png'],
  ['nextjs.org', 'nextjs.org.png'],
  ['notebooklm.google.com', 'notebooklm.google.com.png'],
  ['nuxt.com', 'nuxt.com.png'],
  ['petdex.dev', 'petdex.dev.png'],
  ['ponytail.dev', 'ponytail.dev.png'],
  ['rea.tools', 'rea.tools.png'],
  ['realdubbing.com', 'realdubbing.com.png'],
  ['refactoringguru.cn', 'refactoringguru.cn.png'],
  ['revealjs.com', 'revealjs.com.png'],
  ['setteidreams.net', 'setteidreams.net.png'],
  ['skillsmp.com', 'skillsmp.com.ico'],
  ['split-image.org', 'split-image.org.png'],
  ['tool.mkblog.cn', 'tool.mkblog.cn.png'],
  ['tt-a1i.github.io', 'tt-a1i.github.io.png'],
  ['ttsmaker.com', 'ttsmaker.com.png'],
  ['tubikstudio.com', 'tubikstudio.com.png'],
  ['ui.shadcn.com', 'ui.shadcn.com.png'],
  ['vibetrading.wiki', 'vibetrading.wiki.png'],
  ['vueuse.org', 'vueuse.org.png'],
  ['www.anitabi.cn', 'www.anitabi.cn.png'],
  ['www.awwwards.com', 'www.awwwards.com.png'],
  ['www.blueprint.io', 'www.blueprint.io.png'],
  ['www.davidlubofsky.com', 'www.davidlubofsky.com.png'],
  ['www.utopiatokyo.com', 'www.utopiatokyo.com.png'],
  ['www.zcool.com.cn', 'www.zcool.com.cn.png'],
  ['zajno.com', 'zajno.com.png'],
])
export function publicSiteIcon(site: string, stored: string | null) {
  if (stored?.includes('/market-favicons/selected/') && isSupabaseMarketAssetUrl(stored))
    return stored
  const host = URL.parse(site)?.hostname
  const file = host && files.get(host)
  if (file && (host !== 'github.com' || !stored || !isSupabaseMarketAssetUrl(stored)))
    return '/site-icons/' + file
  return stored && isSupabaseMarketAssetUrl(stored) ? stored : null
}
export function personalImage(logo: unknown) {
  if (
    !logo ||
    typeof logo !== 'object' ||
    !('webp' in logo) ||
    typeof logo.webp !== 'string' ||
    logo.webp.length > 32000 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(logo.webp)
  )
    return null
  const buf = Buffer.from(logo.webp, 'base64')
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null
  return 'data:image/webp;base64,' + logo.webp
}
