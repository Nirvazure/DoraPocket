export const COLLECTION_CATEGORIES = {
  software: '软件应用',
  website: '在线工具',
  news: '资讯阅读',
  official: '官方网站',
  documentation: '学习文档',
  marketplace: '资源素材',
  github: '开源项目',
  skill: 'AI 能力',
  inspiration: '创意灵感',
  other: '其他',
} as const
export type CollectionCategory = keyof typeof COLLECTION_CATEGORIES

// Existing indexes use these labels in their content hashes. Keep them stable.
export const RESOURCE_TYPE_LABELS = {
  news: '资讯阅读',
  official: '官方网站',
  website: '网站应用',
  software: '客户端软件',
  github: 'GitHub 项目',
  skill: 'AI Skill',
  mcp: 'MCP 服务',
  library: '开发库',
  documentation: '文档教程',
  marketplace: '资源市场',
  inspiration: '灵感网站',
  other: '其他资源',
}

export type ResourceType = keyof typeof RESOURCE_TYPE_LABELS

export function isResourceType(input: unknown): input is ResourceType {
  return (
    typeof input === 'string' && Object.prototype.hasOwnProperty.call(RESOURCE_TYPE_LABELS, input)
  )
}

export function normalizeResourceType(input: string): ResourceType {
  return isResourceType(input) ? input : 'other'
}

const projects = new Map<string, string>([
  ['animate.style', 'animate-css/animate.css'],
  ['antd-design-x-vue.netlify.app', 'wzc520pyfm/ant-design-x-vue'],
  ['cn.vitejs.dev', 'vitejs/vite'],
  ['d3js.org', 'd3/d3'],
  ['highlightjs.org', 'highlightjs/highlight.js'],
  ['it-tools.tech', 'CorentinTh/it-tools'],
  ['lucide.dev', 'lucide-icons/lucide'],
  ['masonry.desandro.com', 'desandro/masonry'],
  ['n8n.io', 'n8n-io/n8n'],
  ['primevue.org', 'primefaces/primevue'],
  ['retejs.org', 'retejs/rete'],
  ['sniffnet.net', 'GyulyVGC/sniffnet'],
  ['tensorflow.google.cn', 'tensorflow/tfjs'],
  ['threejs.org', 'mrdoob/three.js'],
  ['tweakcn.com', 'jnsahaj/tweakcn'],
  ['umijs.org', 'umijs/umi'],
  ['usememos.com', 'usememos/memos'],
  ['v2.tauri.app', 'tauri-apps/tauri'],
  ['vue-bits.dev', 'DavidHDev/vue-bits'],
  ['vue-data-ui.graphieros.com', 'graphieros/vue-data-ui'],
  ['vuesax.com', 'lusaxweb/vuesax'],
  ['vuetifyjs.com', 'vuetifyjs/vuetify'],
  ['wails.io', 'wailsapp/wails'],
  ['www.babylonjs.com', 'BabylonJS/Babylon.js'],
  ['www.dyad.sh', 'dyad-sh/dyad'],
  ['www.pyspur.com', 'PySpur-Dev/pyspur'],
  ['www.stagehand.dev', 'browserbase/stagehand'],
  ['www.tailwindcss.cn', 'tailwindlabs/tailwindcss'],
  ['carbon.now.sh', 'carbon-app/carbon'],
  ['rahuldkjain.github.io', 'rahuldkjain/github-profile-readme-generator'],
  ['koodoreader.com', 'koodo-reader/koodo-reader'],
  ['jsoncrack.com', 'AykutSarac/jsoncrack.com'],
  ['cn.vuejs.org', 'vuejs/core'],
  ['hellogithub.com', '521xueweihan/HelloGitHub'],
  ['newsnow.busiyi.world', 'newsnext/newsnow'],
  ['revealjs.com', 'hakimel/reveal.js'],
  ['nuxt.com', 'nuxt/nuxt'],
  ['nextjs.org', 'vercel/next.js'],
  ['4gray.github.io', '4gray/iptvnator'],
  ['ui.shadcn.com', 'shadcn-ui/ui'],
  ['learngitbranching.js.org', 'pcottle/learnGitBranching'],
  ['mockjs.com', 'nuysoft/Mock'],
  ['vueuse.org', 'vueuse/vueuse'],
  ['alvarotrigo.com', 'alvarotrigo/fullPage.js'],
  ['excalidraw.com', 'excalidraw/excalidraw'],
])

function githubHost(host: string) {
  return host === 'github.com' || host === 'www.github.com'
}

export function githubRepository(raw: string): string | null {
  const url = URL.parse(raw)
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    return null
  if (githubHost(url.hostname)) {
    const [, owner, repo] = url.pathname.split('/')
    if (
      !owner ||
      !repo ||
      !/^[a-z0-9-]+$/i.test(owner) ||
      !/^[a-z0-9_.-]+$/i.test(repo) ||
      /^(orgs|users|settings|marketplace|features|topics|collections|sponsors|login|search|notifications|enterprise|apps|site|about|issues|pulls)$/i.test(
        owner,
      )
    )
      return null
    return 'https://github.com/' + owner + '/' + repo.replace(/\.git$/i, '')
  }
  const pathScope: Record<string, string> = {
    '4gray.github.io': '/iptvnator',
    'rahuldkjain.github.io': '/gh-profile-readme-generator',
    'alvarotrigo.com': '/fullPage',
    'tensorflow.google.cn': '/js',
  }
  const prefix = pathScope[url.hostname]
  if (prefix && !url.pathname.startsWith(prefix)) return null
  const repo = projects.get(url.hostname)
  return repo ? 'https://github.com/' + repo : null
}

export function guessResourceType(raw: string, title = ''): CollectionCategory {
  const url = URL.parse(raw)
  if (!url) return 'website'
  const host = url.hostname.replace(/^www\./, '')
  const path = url.pathname
  if (githubHost(host) && githubRepository(raw)) {
    return /\/skills\/[^/]+|\/skill\.md$/i.test(path) ? 'skill' : 'github'
  }
  if (
    /^(skillsmp\.com|smithery\.ai|glama\.ai|mcpservers\.org)$/.test(host) ||
    /\/skills?\/|\/mcp\//i.test(path) ||
    /\b(?:MCP Server|Agent Skills?)\b/i.test(title)
  )
    return 'skill'
  if (
    /^(apps\.apple\.com|play\.google\.com|chromewebstore\.google\.com|addons\.mozilla\.org)$/.test(
      host,
    ) ||
    /\/downloads?(?:\/|$)|\.(?:exe|dmg|apk|msi|deb|appimage)$/i.test(path)
  )
    return 'software'
  if (
    /^(docs?|developer|wiki|learn)\./.test(host) ||
    /\/(docs?|guide|tutorials?|manual|wiki)(?:\/|$)/i.test(path) ||
    /官方文档|使用教程|开发指南|documentation/i.test(title)
  )
    return 'documentation'
  if (
    /^(news|blog|press|rss)\./.test(host) ||
    /^(hellogithub\.com|anyway\.fm|36kr\.com|sspai\.com|newsnow\.busiyi\.world)$/.test(host) ||
    /\/(blog|news|articles?)(?:\/|$)/.test(path) ||
    /新闻|资讯|博客|播客/.test(title)
  )
    return 'news'
  if (
    /^(awwwards\.com|dribbble\.com|behance\.net|zcool\.com\.cn)$/.test(host) ||
    /作品集|创意灵感/.test(title)
  )
    return 'inspiration'
  if (
    /^(flaticon\.com|unsplash\.com|iconfont\.cn|lucide\.dev|uiverse\.io|huggingface\.co)$/.test(
      host,
    ) ||
    /素材库|模板库|图标库/.test(title)
  )
    return 'marketplace'
  if (
    /官方网站|官网|official (?:site|website)/i.test(title) ||
    (path === '/' &&
      /^(apple\.com|openai\.com|microsoft\.com|vuejs\.org|minimaxi\.com)$/.test(host))
  )
    return 'official'
  return 'website'
}

export function collectionCategory(tool: {
  url: string
  resourceType?: string
  placement?: string
  tags: readonly string[]
}): CollectionCategory {
  if (tool.placement === 'inspiration_only') return 'inspiration'
  const type = tool.resourceType
  if (!isResourceType(type)) return guessResourceType(tool.url)
  if (type === 'mcp') return 'skill'
  if (type === 'library')
    return githubHost(URL.parse(tool.url)?.hostname ?? '') ? 'github' : 'documentation'
  return type
}

const tagNames = new Map([
  ['ai agent', '智能体'],
  ['ai 智能体', '智能体'],
  ['ui组件', 'UI 组件'],
  ['ai编程', 'AI 编程'],
  ['ai 绘画', 'AI 绘图'],
  ['github', 'GitHub'],
  ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'],
  ['css', 'CSS'],
  ['pdf', 'PDF'],
  ['mcp', 'MCP'],
  ['ai', 'AI'],
])
const typeNames = new Set<string>([
  ...Object.values(COLLECTION_CATEGORIES),
  ...Object.values(RESOURCE_TYPE_LABELS),
  '网页应用',
  '在线应用',
  '客户端软件',
])
export function normalizeTags(tags: readonly string[]): string[] {
  const unique = new Map<string, string>()
  for (const value of tags) {
    const trimmed = value.trim().replace(/\s+/g, ' ')
    const tag = tagNames.get(trimmed.toLowerCase()) ?? trimmed
    if (tag && !typeNames.has(tag) && !unique.has(tag.toLowerCase()))
      unique.set(tag.toLowerCase(), tag)
  }
  return [...unique.values()]
}
