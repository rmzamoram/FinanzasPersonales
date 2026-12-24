'use client'

import { useState } from 'react'
import type { MesComparado } from '@/lib/calculos'
import { formatoColones, formatoCompacto, formatoMes, formatoMesCorto } from '@/lib/formato'
import type { Mes } from '@/lib/tipos'

const SERIES = [
  { clave: 'ingresos', nombre: 'Ingresos', color: 'bg-ingreso' },
  { clave: 'gastos', nombre: 'Gastos', color: 'bg-gasto' },
] as const

/** Barras de ingresos y gastos por mes. Al pasar o tocar un mes, arriba se leen sus montos. */
export function Comparacion({ meses, alElegir }: { meses: MesComparado[]; alElegir(mes: Mes): void }) {
  const [senalado, setSenalado] = useState<Mes | null>(null)
  const maximo = Math.max(...meses.flatMap((m) => [m.ingresos, m.gastos]))
  const activo = meses.find((m) => m.mes === senalado) ?? meses.at(-1)
  if (maximo === 0 || !activo) return null

  return (
    <section aria-labelledby="titulo-comparacion" className="tarjeta p-4">
      <h2 id="titulo-comparacion" className="font-semibold">
        Últimos {meses.length} meses
      </h2>
      <p className="mt-2 text-sm text-tenue">{formatoMes(activo.mes)}</p>
      <dl className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {SERIES.map(({ clave, nombre, color }) => (
          <div key={clave} className="flex items-center gap-2">
            <span aria-hidden className={`size-3 rounded-sm ${color}`} />
            <dt className="text-tenue">{nombre}</dt>
            <dd className="font-semibold tabular-nums">{formatoColones(activo[clave])}</dd>
          </div>
        ))}
      </dl>

      <p aria-hidden className="mt-4 border-b border-borde/60 pb-1 text-xs text-tenue tabular-nums">
        {formatoCompacto(maximo)}
      </p>
      <ul className="flex" onPointerLeave={() => setSenalado(null)}>
        {meses.map((m) => (
          <li key={m.mes} className="flex-1">
            <button
              type="button"
              aria-label={`Ver ${formatoMes(m.mes)}: ingresos ${formatoColones(m.ingresos)}, gastos ${formatoColones(m.gastos)}`}
              className={`w-full rounded-md ${m.mes === activo.mes ? 'bg-fondo' : ''}`}
              onPointerEnter={() => setSenalado(m.mes)}
              onFocus={() => setSenalado(m.mes)}
              onBlur={() => setSenalado(null)}
              onClick={() => {
                setSenalado(null)
                alElegir(m.mes)
              }}
            >
              <span className="flex h-32 items-end justify-center gap-0.5 border-b border-tenue">
                {SERIES.map(({ clave, color }) => (
                  <span
                    key={clave}
                    className={`w-3.5 rounded-t ${color}`}
                    style={{ height: `${(m[clave] / maximo) * 100}%` }}
                  />
                ))}
              </span>
              <span className="block py-2 text-xs text-tenue">{formatoMesCorto(m.mes)}</span>
            </button>
          </li>
        ))}
      </ul>

      <details className="mt-2 text-sm">
        <summary className="min-h-8 cursor-pointer text-tenue">Ver tabla</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-right tabular-nums">
            <thead className="text-tenue">
              <tr>
                <th className="py-1 text-left font-normal">Mes</th>
                <th className="font-normal">Ingresos</th>
                <th className="font-normal">Gastos</th>
                <th className="font-normal">Balance</th>
              </tr>
            </thead>
            <tbody>
              {meses.map((m) => (
                <tr key={m.mes} className="border-t border-borde">
                  <th className="py-2 text-left font-normal">{formatoMesCorto(m.mes)}</th>
                  <td>{formatoColones(m.ingresos)}</td>
                  <td>{formatoColones(m.gastos)}</td>
                  <td>{formatoColones(m.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
