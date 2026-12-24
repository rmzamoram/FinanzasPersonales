'use client'

import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { mensajeDe } from '@/lib/datos/repositorio'
import { useDatos } from './ProveedorDatos'

export function Encabezado() {
  const { esEjemplo, cerrarSesion } = useDatos()
  const [error, setError] = useState<string | null>(null)
  return (
    <header className="border-b border-borde bg-panel pt-[env(safe-area-inset-top)]">
      {esEjemplo && (
        <p className="bg-acento px-4 py-2 text-center text-sm font-medium text-sobre-acento">
          Datos inventados. Lo que guardés queda solo en este navegador.
        </p>
      )}
      <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-1">
        <p className="font-semibold">Finanzas Personales</p>
        <button
          type="button"
          aria-label="Cerrar sesión"
          className="-mr-3 grid size-12 shrink-0 place-items-center rounded-lg text-tenue"
          onClick={() => cerrarSesion().catch((e: unknown) => setError(mensajeDe(e)))}
        >
          <LogOut aria-hidden size={20} />
        </button>
      </div>
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm text-alerta">
          {error}
        </p>
      )}
    </header>
  )
}
