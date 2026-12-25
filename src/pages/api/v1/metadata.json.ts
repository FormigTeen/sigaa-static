import type { APIRoute } from 'astro'
import { dataSource } from '../../../utils/data.ts'

export const prerender = true

export const GET: APIRoute = async () => {
  const { metadata } = await dataSource

  return new Response(JSON.stringify({
    last_execution_at: metadata?.last_execution_at ?? null,
    semester: metadata?.semester ?? null,
  }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
  })
}
