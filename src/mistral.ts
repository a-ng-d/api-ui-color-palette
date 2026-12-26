import { Mistral } from '@mistralai/mistralai'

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

export const generateColorsFromPrompt = async (
  apiKey: string,
  agentId: string,
  userPrompt: string,
): Promise<{ palette: MistralColorPalette; usage: MistralUsage }> => {
  const mistral = new Mistral({ apiKey })

  const result = await mistral.agents.complete(
    {
      agentId,
      messages: [
        {
          role: 'user',
          content: `You are an expert in design and color theory. Generate a 5-color palette for "${userPrompt}".`,
        },
      ],
    },
    { timeoutMs: MISTRAL_TIMEOUT_MS },
  )

  const content = result.choices[0]?.message?.content

  if (!content) throw new Error('No response received from Mistral AI agent')

  const rawText = typeof content === 'string' ? content : content.map((chunk) => ('text' in chunk ? chunk.text : '')).join('')

  return {
    palette: parsePalette(rawText),
    usage: {
      promptTokens: result.usage?.promptTokens ?? 0,
      completionTokens: result.usage?.completionTokens ?? 0,
    },
  }
}
