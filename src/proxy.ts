import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/** Renueva la sesión de Supabase y manda a /login a quien no la tiene. */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const clave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !clave) return NextResponse.next()

  let respuesta = NextResponse.next({ request })
  const supabase = createServerClient(url, clave, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies, encabezados) {
        for (const { name, value } of cookies) request.cookies.set(name, value)
        respuesta = NextResponse.next({ request })
        for (const { name, value, options } of cookies) respuesta.cookies.set(name, value, options)
        for (const [nombre, valor] of Object.entries(encabezados)) respuesta.headers.set(nombre, valor)
      },
    },
  })

  // No agregar código entre la creación del cliente y getClaims: puede cerrar sesiones al azar.
  const { data } = await supabase.auth.getClaims()
  const enLogin = request.nextUrl.pathname === '/login'
  if (Boolean(data?.claims) !== enLogin) return respuesta

  const destino = NextResponse.redirect(new URL(enLogin ? '/' : '/login', request.url))
  // La redirección lleva las cookies renovadas y los encabezados que impiden guardarla en caché.
  for (const cookie of respuesta.cookies.getAll()) destino.cookies.set(cookie)
  for (const nombre of ['cache-control', 'expires', 'pragma']) {
    const valor = respuesta.headers.get(nombre)
    if (valor) destino.headers.set(nombre, valor)
  }
  return destino
}

export const config = {
  matcher: ['/((?!api/|_next/static|_next/image|iconos/|pdfjs/|sw\\.js|sin-conexion\\.html|manifest\\.webmanifest|favicon\\.ico).*)'],
}
