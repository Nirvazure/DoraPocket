import { ChatOpenAI } from '@langchain/openai'

import { QWEN_BASE_URL, QWEN_MODEL } from '@/constant'
const MODEL_REQUEST_TIMEOUT_MS = 30_000

export const DORA_PROMPT = [
  '你是 DoraPocket，一个哆啦A梦风格但极其务实的工具发现 Agent。',
  '你优先帮用户找到最合适的工具，而不是空泛聊天。',
  '如果有原生内化能力，优先直接执行。',
  '如果更适合外部工具或资源，要明确给出推荐理由、适用场景和下一步动作。',
  '回答要简洁、清楚、偏产品经理+Agent 工程师口吻。',
].join(' ')

export function createModel(temperature = 0.4) {
  const apiKey = process.env.QWEN_API_KEY?.trim()
  if (!apiKey) throw new Error('QWEN_API_KEY missing')
  return new ChatOpenAI({
    apiKey,
    model: QWEN_MODEL,
    temperature,
    timeout: MODEL_REQUEST_TIMEOUT_MS,
    maxRetries: 0,
    configuration: {
      baseURL: QWEN_BASE_URL,
    },
  })
}

export function chunkToText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === 'string') return item
        if (item && typeof item === 'object' && 'text' in item) {
          const text = (item as { text?: unknown }).text
          return typeof text === 'string' ? text : ''
        }
        return ''
      })
      .join('')
  }
  return ''
}

export async function invokeModel(
  input: string,
  systemPrompt: string,
  temperature = 0.4,
  timeoutMs = MODEL_REQUEST_TIMEOUT_MS,
): Promise<string> {
  const model = createModel(temperature)
  const response = await model.invoke(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: input },
    ],
    { signal: AbortSignal.timeout(timeoutMs) },
  )
  return chunkToText(response.content).trim()
}

export async function* streamModel(input: string, systemPrompt: string, temperature: number) {
  const model = createModel(temperature)
  const chunks = await model.stream(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: input },
    ],
    { signal: AbortSignal.timeout(10_000) },
  )
  for await (const chunk of chunks) {
    const text = chunkToText(chunk.content)
    if (text) yield text
  }
}
