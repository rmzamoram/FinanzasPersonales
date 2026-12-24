'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { obtenerRepositorio } from '@/lib/datos'
import { mensajeDe } from '@/lib/datos/repositorio'

export default function PaginaLogin() {
  const router = useRouter()
  const { esEjemplo } = obtenerRepositorio()
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const campos = new FormData(evento.currentTarget)
    setEnviando(true)
    setError(null)
    try {
      await obtenerRepositorio().iniciarSesion(String(campos.get('correo') ?? ''), String(campos.get('clave') ?? ''))
      router.replace('/')
    } catch (e) {
      setError(mensajeDe(e))
      setEnviando(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <h1 className="text-2xl font-bold">Finanzas Personales</h1>
      <p className="mt-1 text-tenue">Tus ingresos y gastos</p>
      <form onSubmit={entrar} className="mt-8 space-y-4">
        {esEjemplo ? (
          <p className="rounded-lg border border-borde bg-panel p-4">
            Supabase no está configurado. Podés entrar sin cuenta y probar la app con datos inventados.
          </p>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block font-medium">Correo</span>
              <input className="campo" type="email" name="correo" autoComplete="username" required />
            </label>
            <label className="block">
              <span className="mb-1 block font-medium">Contraseña</span>
              <input className="campo" type="password" name="clave" autoComplete="current-password" required />
            </label>
          </>
        )}
        {error && (
          <p role="alert" className="text-alerta">
            {error}
          </p>
        )}
        <button type="submit" className="boton w-full" disabled={enviando}>
          {enviando ? 'Entrando…' : esEjemplo ? 'Entrar con datos de ejemplo' : 'Entrar'}
        </button>
      </form>
    </main>
  )
}
