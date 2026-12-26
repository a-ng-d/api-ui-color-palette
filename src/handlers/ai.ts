import { generateColorsFromPrompt } from '../mistral'
import type { HandlerContext } from '../types'

export const MAX_PROMPT_LENGTH = 2000

export const handleGenerateColorsFromPrompts = async ({ request, env, corsHeaders, jsonHeaders }: HandlerContext): Promise<Response> => {
  const fail = (status: number, message: string, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify({ message }) as BodyInit, { status, headers: { ...corsHeaders, ...headers } })

  let prompt: unknown

  try {
    prompt = ((await request.json()) as { prompt?: unknown } | null)?.prompt
  } catch {
    return fail(400, 'Invalid JSON body')
  }

  if (typeof prompt !== 'string' || prompt.trim() === '') return fail(400, 'Missing "prompt" field')
  if (prompt.length > MAX_PROMPT_LENGTH) return fail(400, `"prompt" must not exceed ${MAX_PROMPT_LENGTH} characters`)

  // No account is required, so requests are limited per IP address
  const { success } = await env.AI_RATE_LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' })
  if (!success) return fail(429, 'Too many requests, please retry in a minute', { 'Retry-After': '60' })

  try {
    const { palette, usage } = await generateColorsFromPrompt(env.MISTRAL_API_KEY, env.MISTRAL_AGENT_ID, prompt)
    return new Response(JSON.stringify({ ...palette, usage }) as BodyInit, { status: 200, headers: jsonHeaders })
  } catch (error) {
    console.error(error)
    if (error instanceof Error && ['RequestTimeoutError', 'TimeoutError'].includes(error.name))
      return fail(504, 'The AI agent took too long to respond')
    return fail(500, 'The AI agent is unavailable')
  }
}
