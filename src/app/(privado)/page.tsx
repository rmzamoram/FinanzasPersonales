'use client'

import { ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Comparacion } from '@/componentes/Comparacion'
import { useDatos } from '@/componentes/ProveedorDatos'
import { compararMeses, resumirMes, type FilaCategoria } from '@/lib/calculos'
import { mesDe, sumarMeses } from '@/lib/fechas'
import { formatoColones, formatoMes } from '@/lib/formato'
import type { Mes } from '@/lib/tipos'

export default function PaginaResumen() {
  const { datos, hoy } = useDatos()
  const actual = mesDe(hoy)
  // null = mes actual: si la app queda abierta y cambia el mes, lo sigue.
  const [elegido, setElegido] = useState<Mes | null>(null)
  const mes = elegido ?? actual
  const resumen = resumirMes(datos, mes)
  const ir = (nuevo: Mes) => setElegido(nuevo === actual ? null : nuevo)

  const mayor = Math.max(0, ...resumen.categorias.map((c) => c.gastado))

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Resumen del mes</h1>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Mes anterior" className="boton-secundario w-12 px-0" onClick={() => ir(sumarMeses(mes, -1))}>
          <ChevronLeft aria-hidden size={20} />
        </button>
        <div className="text-center">
          <p aria-live="polite" className="text-lg font-semibold">
            {formatoMes(mes)}
          </p>
          {mes !== actual && (
            <button type="button" className="min-h-8 px-2 text-sm font-medium text-acento" onClick={() => ir(actual)}>
              Ir al mes actual
            </button>
          )}
        </div>
        <button type="button" aria-label="Mes siguiente" className="boton-secundario w-12 px-0" onClick={() => ir(sumarMeses(mes, 1))}>
          <ChevronRight aria-hidden size={20} />
        </button>
      </div>

      <section aria-label="Totales" className="tarjeta p-4">
        <dl>
          <dt className="text-sm text-tenue">Balance</dt>
          <dd className={`text-3xl font-bold tabular-nums ${resumen.balance < 0 ? 'text-alerta' : ''}`}>
            {formatoColones(resumen.balance)}
          </dd>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <dt className="text-sm text-tenue">Ingresos</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatoColones(resumen.ingresos)}</dd>
            </div>
            <div>
              <dt className="text-sm text-tenue">Gastos</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatoColones(resumen.gastos)}</dd>
            </div>
          </div>
        </dl>
        <p className="mt-3 text-sm text-tenue">
          {resumen.porcentaje === null
            ? 'Sin ingresos registrados'
            : `Gastaste el ${resumen.porcentaje} % de tus ingresos`}
        </p>
      </section>

      <section aria-labelledby="titulo-categorias">
        <h2 id="titulo-categorias" className="mb-2 font-semibold">
          Gastos por categoría
        </h2>
        {resumen.categorias.length > 0 ? (
          <ul className="tarjeta divide-y divide-borde">
            {resumen.categorias.map((fila) => (
              <Categoria key={fila.categoria.id} fila={fila} mayor={mayor} />
            ))}
          </ul>
        ) : (
          <p className="tarjeta p-4 text-tenue">Sin gastos en este mes.</p>
        )}
      </section>

      <Comparacion meses={compararMeses(datos, mes)} alElegir={ir} />
    </div>
  )
}

/** Con límite, la barra mide lo usado del límite. Sin límite, compara con la categoría mayor. */
function Categoria({ fila: { categoria, gastado, limite, disponible }, mayor }: { fila: FilaCategoria; mayor: number }) {
  const pasado = disponible !== null && disponible < 0
  const total = limite ?? mayor
  const ancho = total > 0 ? Math.min(100, (gastado / total) * 100) : 0
  return (
    <li className="p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="wrap-anywhere">{categoria.nombre}</h3>
        <p className="shrink-0 font-semibold tabular-nums">{formatoColones(gastado)}</p>
      </div>
      <div aria-hidden className={`mt-2 h-2 rounded ${limite === null ? '' : 'bg-borde'}`}>
        <div className={`h-full rounded ${pasado ? 'bg-alerta' : 'bg-gasto'}`} style={{ width: `${ancho}%` }} />
      </div>
      {limite !== null && disponible !== null && (
        <p className={`mt-2 flex items-center gap-1 text-sm tabular-nums ${pasado ? 'text-alerta' : 'text-tenue'}`}>
          {pasado && <TriangleAlert aria-hidden size={16} />}
          {pasado ? `Pasado por ${formatoColones(-disponible)}` : `Quedan ${formatoColones(disponible)}`} de{' '}
          {formatoColones(limite)}
        </p>
      )}
    </li>
  )
}
