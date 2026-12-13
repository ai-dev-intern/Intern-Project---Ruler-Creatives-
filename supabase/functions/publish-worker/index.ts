import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { processDueJobs } from '../_shared/publishing.ts'

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin')
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) })
  const secret = Deno.env.get('WORKER_SECRET')
  if (!secret || request.headers.get('x-worker-secret') !== secret)
    return jsonResponse({ error: 'Unauthorized worker request.' }, 401, origin)
  try {
    const processed = await processDueJobs()
    return jsonResponse({ processed }, 200, origin)
  } catch (error) {
    console.error('Publishing worker failed:', error)
    return jsonResponse({ error: 'Publishing worker failed.' }, 500, origin)
  }
})
