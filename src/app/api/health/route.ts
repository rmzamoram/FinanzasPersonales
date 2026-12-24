import { createClient } from '@supabase/supabase-js'

// Sin esto, la respuesta podría quedar guardada y la base no recibiría la consulta.
export const dynamic = 'force-dynamic'

/** Hace una consulta mínima a la base. Es público: no devuelve datos ni detalles del error. */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const clave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  let ok = false
  if (url && clave) {
    try {
      const supabase = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } })
      const { data, error } = await supabase.rpc('ping').abortSignal(AbortSignal.timeout(8000))
      if (error) console.error('Falló la consulta de salud', error)
      ok = !error && data === true
    } catch (error) {
      console.error('Falló la consulta de salud', error)
    }
  }
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } })
}
