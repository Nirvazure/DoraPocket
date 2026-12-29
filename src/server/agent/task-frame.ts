import type { AgentTaskFrame } from '@/shared/market/market-types'
import { extractColdStartTaskLine } from '@/shared/discovery/starter-intake'
import type { ClarificationMessage } from '@/shared/discovery/clarification-session-types'

type PreferenceFields = Pick<
  AgentTaskFrame,
  | 'budgetPreference'
  | 'authPreference'
  | 'evidenceRequirement'
  | 'languagePreference'
  | 'platformPreference'
  | 'urgency'
>
type PreferenceRule = {
  [K in keyof Required<PreferenceFields>]: readonly [
    RegExp,
    K,
    Exclude<PreferenceFields[K], undefined>,
    string,
  ]
}[keyof PreferenceFields]

// Match whole alternatives from left to right, including negations before their positive suffix.
const rules: PreferenceRule[] = [
  [
    /(?:不需要|不用|不要|无需)(?:附|提供)?(?:引用来源|引用|来源)/,
    'evidenceRequirement',
    'not_required',
    '不需要引用',
  ],
  [/要附来源|要引用来源|引用|来源|可核验/, 'evidenceRequirement', 'citations', '要附来源'],
  [/按量付费/, 'budgetPreference', 'pay_as_you_go', '按量付费'],
  [/企业预算/, 'budgetPreference', 'enterprise_budget', '企业预算'],
  [/预算(?:不限|无所谓)|不(?:需要|要求)免费(?:了)?/, 'budgetPreference', null, '预算不限'],
  [
    /不(?:接受|想|要)(?:付费|订阅)|免费(?:优先)?|不要钱|\bfree\b/i,
    'budgetPreference',
    'free_first',
    '免费优先',
  ],
  [
    /(?:可以接受|可接受|可以|接受|可)?(?:订阅|付费)(?:也可以)?/,
    'budgetPreference',
    'subscription_ok',
    '可接受订阅',
  ],
  [
    /免注册(?:优先)?|(?:不需要|不想|不用|无需|不要|不接受|不能接受|免)(?:注册|登录)/,
    'authPreference',
    'no_signup',
    '免注册优先',
  ],
  [
    /(?:可以接受|接受|可以|能|可)(?:注册|登录)(?:账号)?|注册(?:也可以|不限)|不(?:需要|要求)免注册/,
    'authPreference',
    'signup_ok',
    '可以注册',
  ],
  [/英文也可以|英文优先|不需要中文/, 'languagePreference', 'english_ok', '英文也可以'],
  [/中文(?:体验|优先)?/, 'languagePreference', 'chinese', '中文体验'],
  [/(?:不需要|不用|无需|不要)\s*\bapi\b/i, 'platformPreference', null, '无需 API'],
  [/(?:需要\s*)?\bapi\b/i, 'platformPreference', 'api', '需要 API'],
  [/移动端(?:优先)?|手机(?:端)?/, 'platformPreference', 'mobile', '移动端优先'],
  [/网页端|网页版|\bweb\b/i, 'platformPreference', 'web', '网页端'],
  [/最快上手|最快开始|快速开始|立刻开始/, 'urgency', 'fast_start', '最快上手'],
  [/(?:结果)?质量优先/, 'urgency', 'quality_first', '结果质量优先'],
]

const preferencePattern = new RegExp(rules.map(([pattern]) => pattern.source).join('|'), 'gi')

function preferenceFor(token: string) {
  return rules.find(([pattern]) => pattern.test(token))!
}

function coldStartLine(text: string, label: string) {
  return text.match(new RegExp('^' + label + '：(.+)$', 'm'))?.[1]?.trim() ?? null
}

function hasScenario(text: string) {
  const remainder = text
    .replace(preferencePattern, '')
    .replace(
      /隐私敏感|隐私安全|无广告优先|小团队|个人使用|团队协作|企业协作|预算|平台|注册偏好/g,
      '',
    )
    .replace(
      /请|帮我|给我|我想要?|我要|我需要|想要|需要|推荐|找|选|用|一个|一款|一些|几个|个|款|好用|合适|工具|网站|软件|应用|智能|人工|\bAI\b/gi,
      '',
    )
    .replace(
      /最好|优先|必须|还是|希望|改为|改成|的|都可以|都行|就好|即可|随便|不知道|不确定|不限|没要求|[\s，。！？、,.!?；;：:]/g,
      '',
    )
  return remainder.length > 0
}

function resolveTask(
  anchor: string,
  supplements: string[] = [],
): { taskFrame: AgentTaskFrame; query: string } {
  const cold = anchor.startsWith('【冷启动】')
  const role = cold ? coldStartLine(anchor, '身份') : null
  const starter = cold ? coldStartLine(anchor, '约束') : null
  const labels =
    starter && !['无', '无特别约束'].includes(starter)
      ? starter
          .split(/[、,，/]/)
          .map((label) => label.trim())
          .filter(Boolean)
      : []
  const turns = [cold ? extractColdStartTaskLine(anchor) : anchor, ...supplements]
  const preferences: PreferenceFields = {
    budgetPreference: null,
    authPreference: null,
    evidenceRequirement: null,
    languagePreference: null,
    platformPreference: null,
    urgency: 'unspecified',
  }
  const constraints = new Map<string, string>()
  for (const text of [...labels, ...turns]) {
    const tokens = text.match(preferencePattern) ?? []
    for (const token of tokens) {
      const [, field, value, label] = preferenceFor(token)
      Object.assign(preferences, { [field]: value })
      constraints.set(field, label)
    }
    if (labels.includes(text) && !tokens.length) constraints.set(text, text)
    if (/隐私敏感|隐私安全|安全/.test(text)) constraints.set('隐私敏感', '隐私敏感')
    if (/小团队|团队协作/.test(text) && !text.startsWith('小团队 ('))
      constraints.set('小团队', '小团队')
  }

  // Preserve task-specific wording (including mandatory qualifiers), but never feed
  // obsolete choices back into retrieval, ranking or the explanation model.
  const effective = turns.map((text) =>
    text
      .replace(preferencePattern, (token) => {
        const [, field, value] = preferenceFor(token)
        return preferences[field] === value ? token : ''
      })
      .replace(/[、，,]{2,}/g, '，')
      .replace(/^[、，,\s]+|[、，,\s]+$/g, ''),
  )
  const scenario = effective.filter(hasScenario).join('，') || null
  const goal = scenario ?? effective[0]
  const missingInputs: string[] = []
  if (!scenario) {
    missingInputs.push('使用场景')
    if (!constraints.has('budgetPreference')) missingInputs.push('预算偏好')
    if (!constraints.has('authPreference')) missingInputs.push('注册偏好')
  }
  const taskFrame: AgentTaskFrame = {
    ...preferences,
    mode: /收藏|口袋/.test(goal) ? 'manage_pocket' : 'discover',
    goal,
    role,
    scenario,
    constraints: [...constraints.values()],
    missingInputs,
    confidenceDrivers: scenario ? [] : ['任务描述过泛'],
  }

  const latest = effective.at(-1)
  const stated = new Set(
    [goal, latest]
      .join('，')
      .match(preferencePattern)
      ?.map((token) => preferenceFor(token)[3]),
  )
  const extra = taskFrame.constraints.filter((label) => !goal.includes(label) && !stated.has(label))
  const query = [
    goal,
    role && role !== '未指定' ? '身份：' + role : '',
    supplements.length && latest && !hasScenario(latest) ? '用户最新补充：' + latest : '',
    extra.length ? '约束：' + extra.join('、') : '',
  ]
    .filter(Boolean)
    .join('\n')
  return { taskFrame, query }
}

export function buildTaskFrame(userText: string) {
  return resolveTask(userText.trim()).taskFrame
}

export function resolveConversationTask(
  message: string,
  input?: { anchorPrompt: string; priorMessages: ClarificationMessage[]; skipClarify?: boolean },
) {
  const anchor = input?.anchorPrompt.trim() || message.trim()
  const supplements = (input?.priorMessages ?? [])
    .filter((item) => item.role === 'user')
    .map((item) => item.content.trim())
    .filter(Boolean)
  if (supplements[0] === anchor) supplements.shift()
  const latest = message.trim()
  if (!(input?.skipClarify && latest === '跳过') && (latest !== anchor || supplements.length)) {
    supplements.push(latest)
  }
  return resolveTask(anchor, supplements)
}
