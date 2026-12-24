'use client'

import type { ReactNode } from 'react'
import { formatoColones, leerMonto } from '@/lib/formato'

export function Campo({ etiqueta, error, children }: { etiqueta: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block">
        <span className="mb-1 block font-medium">{etiqueta}</span>
        {children}
      </label>
      {error && (
        <p role="alert" className="mt-1 text-sm text-alerta">
          {error}
        </p>
      )}
    </div>
  )
}

interface PropsMonto {
  etiqueta: string
  valor: string
  alCambiar(valor: string): void
  error?: string
}

/** Muestra debajo el monto que se va a guardar: "12.450" y "12,45" se confunden fácil. */
export function CampoMonto({ etiqueta, valor, alCambiar, error }: PropsMonto) {
  const leido = leerMonto(valor)
  return (
    <div>
      <Campo etiqueta={etiqueta} error={error}>
        <input
          className="campo tabular-nums"
          inputMode="decimal"
          autoComplete="off"
          value={valor}
          onChange={(e) => alCambiar(e.target.value)}
        />
      </Campo>
      {!error && leido !== null && <p className="mt-1 text-sm text-tenue tabular-nums">{formatoColones(leido)}</p>}
    </div>
  )
}
