import type OpenAI from 'openai'
import { getAgentSpec, type AgentId } from './agents'
import { getOpenAI, MODELS } from './openai'

export type AgentMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

type BaseTaskInput = {
  agent: AgentId
  model: string
  messages: AgentMessage[]
  maxTokens: number
  temperature?: number
  responseFormat?: 'json_object'
}

export async function invokeTextTask(input: BaseTaskInput): Promise<{
  text: string
  usage?: OpenAI.Chat.Completions.ChatCompletion['usage']
}> {
  const response = await invokeCompletion(input)
  return {
    text: response.choices[0]?.message?.content?.trim() ?? '',
    usage: response.usage ?? undefined,
  }
}

export async function invokeJsonTask<T>(
  input: BaseTaskInput,
  fallback: T,
): Promise<{
  value: T
  raw: string
  usage?: OpenAI.Chat.Completions.ChatCompletion['usage']
}> {
  const response = await invokeCompletion({
    ...input,
    responseFormat: 'json_object',
  })

  const raw = response.choices[0]?.message?.content || '{}'
  try {
    return {
      value: JSON.parse(raw) as T,
      raw,
      usage: response.usage ?? undefined,
    }
  } catch (error) {
    console.error(`[ai.runtime] ${input.agent} invalid json:`, error)
    return {
      value: fallback,
      raw,
      usage: response.usage ?? undefined,
    }
  }
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const client = getOpenAI()
  const cleaned = texts.map((text) => text.trim())
  const response = await client.embeddings.create({
    model: MODELS.memoryEmbed,
    input: cleaned,
  })
  return response.data.map((item) => item.embedding)
}

async function invokeCompletion(input: BaseTaskInput): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  const client = getOpenAI()
  const startedAt = Date.now()
  const model = input.model
  const isGpt5Family = /^gpt-5/i.test(model)

  try {
    const response = await client.chat.completions.create(
      isGpt5Family
        ? {
            model,
            messages: input.messages,
            response_format: input.responseFormat ? { type: input.responseFormat } : undefined,
            max_completion_tokens: input.maxTokens,
            temperature: input.temperature,
          }
        : {
            model,
            messages: input.messages,
            response_format: input.responseFormat ? { type: input.responseFormat } : undefined,
            max_tokens: input.maxTokens,
            temperature: input.temperature,
          },
    )

    logAgentCall(input.agent, model, startedAt, response.usage ?? undefined, 'ok')
    return response
  } catch (error) {
    logAgentCall(input.agent, model, startedAt, undefined, 'fail')
    throw error
  }
}

function logAgentCall(
  agent: AgentId,
  model: string,
  startedAt: number,
  usage: OpenAI.Chat.Completions.ChatCompletion['usage'],
  status: 'ok' | 'fail',
): void {
  const spec = getAgentSpec(agent)
  const durationMs = Date.now() - startedAt
  const usageText = usage
    ? ` in=${usage.prompt_tokens ?? '?'} out=${usage.completion_tokens ?? '?'} total=${usage.total_tokens ?? '?'}`
    : ''
  console.info(`[ai.${agent}] ${status} domain=${spec.domain} model=${model} ms=${durationMs}${usageText}`)
}
