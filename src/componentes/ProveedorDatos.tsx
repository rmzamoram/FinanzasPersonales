'use client'

import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { obtenerRepositorio } from '@/lib/datos'
import { mensajeDe, type Repositorio } from '@/lib/datos/repositorio'
import { hoyEnCostaRica } from '@/lib/fechas'
import type { Datos, Fecha } from '@/lib/tipos'

interface ContextoDatos {
  datos: Datos
  hoy: Fecha
  esEjemplo: boolean
  /** Ejecuta el cambio y vuelve a leer los datos. Si el cambio falla, lanza el error. */
  guardar(cambio: (repo: Repositorio) => Promise<void>): Promise<void>
  cerrarSesion(): Promise<void>
}

const Contexto = createContext<ContextoDatos | null>(null)

export function useDatos(): ContextoDatos {
  const valor = useContext(Contexto)
  if (!valor) throw new Error('useDatos se usa dentro de ProveedorDatos')
  return valor
}

export function ProveedorDatos({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [cargado, setCargado] = useState<{ datos: Datos; hoy: Fecha } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ultimaCarga = useRef(0)

  const cargar = useCallback(async () => {
    // Si hay varias lecturas en curso, solo cuenta la última: una respuesta vieja no pisa datos nuevos.
    const numero = ++ultimaCarga.current
    try {
      const repo = obtenerRepositorio()
      if (!(await repo.haySesion())) {
        router.replace('/login')
        return
      }
      const datos = await repo.leerDatos()
      if (numero !== ultimaCarga.current) return
      setCargado({ datos, hoy: hoyEnCostaRica() })
      setError(null)
    } catch (e) {
      if (numero === ultimaCarga.current) setError(mensajeDe(e))
    }
  }, [router])

  useEffect(() => {
    void cargar()
    // La app instalada queda abierta por días: al volver, actualiza la fecha y los datos.
    const alVolver = () => {
      if (document.visibilityState === 'visible') void cargar()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [cargar])

  const cerrarSesion = useCallback(async () => {
    await obtenerRepositorio().cerrarSesion()
    router.replace('/login')
  }, [router])

  const valor = useMemo<ContextoDatos | null>(() => {
    if (!cargado) return null
    const repo = obtenerRepositorio()
    return {
      ...cargado,
      esEjemplo: repo.esEjemplo,
      guardar: async (cambio) => {
        try {
          await cambio(repo)
        } finally {
          // También después de un error: el cambio pudo llegar a la base aunque la respuesta se perdiera.
          void cargar()
        }
      },
      cerrarSesion,
    }
  }, [cargado, cargar, cerrarSesion])

  return (
    <>
      {error && (
        <div role="alert" className="m-4 rounded-lg border border-alerta bg-panel p-4">
          <p>{error}</p>
          <div className="mt-3 flex gap-3">
            <button type="button" className="boton-secundario flex-1" onClick={() => void cargar()}>
              Reintentar
            </button>
            <button
              type="button"
              className="boton-secundario flex-1"
              onClick={() => cerrarSesion().catch((e: unknown) => setError(mensajeDe(e)))}
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      )}
      {valor ? (
        <Contexto value={valor}>{children}</Contexto>
      ) : (
        !error && (
          <p role="status" className="p-8 text-center text-tenue">
            Cargando…
          </p>
        )
      )}
    </>
  )
}
