import { Mistral } from '@mistralai/mistralai'
import type { ReasoningEffort } from '@mistralai/mistralai/models/components'

export interface MistralColor {
  name: string
  hex: string
  rgb: { r: number; g: number; b: number }
  description?: string
}

export interface MistralColorPalette {
  primary: MistralColor
  text: MistralColor
  success: MistralColor
  warning: MistralColor
  alert: MistralColor
}

export interface MistralUsage {
  promptTokens: number
  completionTokens: number
}

export const MISTRAL_TIMEOUT_MS = 60_000

const ROLES = ['primary', 'text', 'success', 'warning', 'alert'] as const

const isColor = (color: unknown): color is MistralColor => {
  const { name, rgb } = (color ?? {}) as Partial<MistralColor>
  return typeof name === 'string' && [rgb?.r, rgb?.g, rgb?.b].every((channel) => Number.isFinite(channel))
}

export const parsePalette = (rawText: string): MistralColorPalette => {
  const jsonMatch = rawText.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/)
  const cleanedContent = jsonMatch?.[1]?.trim() ?? rawText.trim()

  let palette: MistralColorPalette

  try {
    palette = JSON.parse(cleanedContent)
  } catch {
    throw new Error('Malformed response from Mistral AI agent (invalid JSON)')
  }

  if (!ROLES.every((role) => isColor(palette?.[role]))) throw new Error('Incomplete response from Mistral AI agent - missing colors')

  return palette
}

const isRefused = (error: unknown): boolean => (error as { statusCode?: number } | null)?.statusCode === 400

// Hidden reasoning depends on the model, not on the palette: it is not reported as consumed
const getReasoningTokens = (usage: Record<string, unknown> | undefined): number => {
  const details = (usage?.completion_tokens_details ?? usage?.completionTokensDetails) as Record<string, unknown> | undefined
  const tokens = Number(details?.reasoning_tokens ?? details?.reasoningTokens ?? 0)
  return Number.isFinite(tokens) ? tokens : 0
}

export const generateColorsFromPrompt = async (
  apiKey: string,
  agentId: string,
  userPrompt: string,
): Promise<{ palette: MistralColorPalette; usage: MistralUsage }> => {
  const mistral = new Mistral({ apiKey })

  const complete = (reasoningEffort?: string) =>
    mistral.agents.complete(
      {
        agentId,
        messages: [
          {
            role: 'user',
            content: `You are an expert in design and color theory. Generate a 5-color palette for "${userPrompt}".`,
          },
        ],
        ...(reasoningEffort ? { reasoningEffort: reasoningEffort as ReasoningEffort } : {}),
      },
      { timeoutMs: MISTRAL_TIMEOUT_MS },
    )

  let result: Awaited<ReturnType<typeof complete>> | undefined

  // Models do not accept the same levels, and refuse the others with a 400:
  // use the lowest one that the model of the agent supports
  for (const reasoningEffort of ['none', 'low']) {
    try {
      result = await complete(reasoningEffort)
      break
    } catch (error) {
      if (!isRefused(error)) throw error
    }
  }

  result ??= await complete()

  const content = result.choices[0]?.message?.content

  if (!content) throw new Error('No response received from Mistral AI agent')

  const rawText = typeof content === 'string' ? content : content.map((chunk) => ('text' in chunk ? chunk.text : '')).join('')

  return {
    palette: parsePalette(rawText),
    usage: {
      promptTokens: result.usage?.promptTokens ?? 0,
      completionTokens: Math.max(0, (result.usage?.completionTokens ?? 0) - getReasoningTokens(result.usage)),
    },
  }
}
