export interface Env {
  MISTRAL_API_KEY: string
  MISTRAL_AGENT_ID: string
  AI_RATE_LIMITER: RateLimit
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  SUPABASE_PALETTES_TABLE: string
  SUPABASE_PALETTES_VIEW: string
  AUTH_WORKER_URL: string
  AUTH_URL: string
  MIXPANEL_TOKEN?: string
}

export type HandlerContext = {
  request: Request
  env: Env
  ctx: ExecutionContext
  corsHeaders: Record<string, string>
  jsonHeaders: Record<string, string>
}
