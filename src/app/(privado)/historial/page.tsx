'use client'

import { Ban, Download, Pencil, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { FormularioMovimiento } from '@/componentes/FormularioMovimiento'
import { useDatos } from '@/componentes/ProveedorDatos'
import { sumar } from '@/lib/calculos'
import { mensajeDe } from '@/lib/datos/repositorio'
import { mesDe } from '@/lib/fechas'
import { formatoColones, formatoFecha, formatoMes } from '@/lib/formato'
import { aCsv, filtrar, mesesCon, SIN_FILTROS, type Filtros } from '@/lib/historial'
import type { Movimiento } from '@/lib/tipos'

const TANDA = 100

export default function PaginaHistorial() {
  const { datos, hoy } = useDatos()
  const [filtros, setFiltros] = useState<Filtros>(() => ({ ...SIN_FILTROS, mes: mesDe(hoy) }))
  const [visibles, setVisibles] = useState(TANDA)
  const [enEdicion, setEnEdicion] = useState<Movimiento | null>(null)

  if (enEdicion) return <FormularioMovimiento movimiento={enEdicion} alCerrar={() => setEnEdicion(null)} />

  const cambiar = (cambio: Partial<Filtros>) => {
    setFiltros((previos) => ({ ...previos, ...cambio }))
    setVisibles(TANDA)
  }
  const encontrados = filtrar(datos, filtros)
  const neto = sumar(encontrados.map((m) => (m.tipo === 'ingreso' ? m.monto : -m.monto)))
  const meses = [...new Set([mesDe(hoy), ...mesesCon(datos.movimientos)])].sort().reverse()

  function exportar() {
    const direccion = URL.createObjectURL(new Blob([aCsv(encontrados, datos)], { type: 'text/csv;charset=utf-8' }))
    const enlace = document.createElement('a')
    enlace.href = direccion
    enlace.download = `movimientos-${filtros.mes || 'todos'}.csv`
    enlace.click()
    setTimeout(() => URL.revokeObjectURL(direccion), 10_000)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Historial</h1>
      <div className="grid grid-cols-2 gap-3">
        <input
          type="search"
          className="campo col-span-2"
          aria-label="Buscar"
          placeholder="Buscar"
          value={filtros.texto}
          onChange={(e) => cambiar({ texto: e.target.value })}
        />
        <select className="campo col-span-2" aria-label="Mes" value={filtros.mes} onChange={(e) => cambiar({ mes: e.target.value })}>
          <option value="">Todos los meses</option>
          {meses.map((mes) => (
            <option key={mes} value={mes}>
              {formatoMes(mes)}
            </option>
          ))}
        </select>
        <select
          className="campo"
          aria-label="Tipo"
          value={filtros.tipo}
          onChange={(e) => cambiar({ tipo: e.target.value, categoriaId: '' })}
        >
          <option value="">Todo</option>
          <option value="gasto">Gastos</option>
          <option value="ingreso">Ingresos</option>
        </select>
        <select
          className="campo"
          aria-label="Categoría"
          value={filtros.categoriaId}
          onChange={(e) => cambiar({ categoriaId: e.target.value })}
        >
          <option value="">Categorías</option>
          {datos.categorias
            .filter((c) => !filtros.tipo || c.tipo === filtros.tipo)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
        </select>
        <label className="col-span-2 flex min-h-10 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-acento"
            checked={filtros.verAnulados}
            onChange={(e) => cambiar({ verAnulados: e.target.checked })}
          />
          Ver anulados
        </label>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-sm text-tenue tabular-nums">
          {encontrados.length === 1 ? '1 movimiento' : `${encontrados.length} movimientos`}
          {!filtros.verAnulados && encontrados.length > 0 && ` · Neto ${formatoColones(neto)}`}
        </p>
        <button type="button" className="boton-secundario shrink-0" disabled={encontrados.length === 0} onClick={exportar}>
          <Download aria-hidden size={18} />
          CSV
        </button>
      </div>

      {encontrados.length > 0 && (
        <ul className="tarjeta divide-y divide-borde">
          {encontrados.slice(0, visibles).map((m) => (
            <Fila key={m.id} movimiento={m} alEditar={() => setEnEdicion(m)} />
          ))}
        </ul>
      )}
      {encontrados.length > visibles && (
        <button type="button" className="boton-secundario w-full" onClick={() => setVisibles((n) => n + TANDA)}>
          Ver más
        </button>
      )}
    </div>
  )
}

function Fila({ movimiento: m, alEditar }: { movimiento: Movimiento; alEditar(): void }) {
  const { datos, guardar } = useDatos()
  const [confirmando, setConfirmando] = useState(false)
  const [ocupada, setOcupada] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const categoria = datos.categorias.find((c) => c.id === m.categoria_id)?.nombre ?? 'Sin categoría'

  async function anular(anulado: boolean) {
    setOcupada(true)
    setError(null)
    try {
      await guardar((repo) => repo.anularMovimiento(m.id, anulado))
    } catch (e) {
      setError(mensajeDe(e))
      setOcupada(false)
    }
  }

  return (
    <li className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium wrap-anywhere">{m.detalle ?? categoria}</p>
          <p className="text-sm text-tenue">
            {[formatoFecha(m.fecha), m.detalle && categoria, m.medio_pago].filter(Boolean).join(' · ')}
          </p>
        </div>
        <p className="shrink-0 font-semibold tabular-nums">
          {m.tipo === 'ingreso' ? '+' : '−'}
          {formatoColones(m.monto)}
        </p>
      </div>

      {confirmando ? (
        <div className="mt-3 flex items-center gap-3">
          <p className="flex-1 font-medium">¿Anular?</p>
          <button type="button" className="boton-secundario" disabled={ocupada} onClick={() => setConfirmando(false)}>
            No
          </button>
          <button type="button" className="boton-secundario text-alerta" disabled={ocupada} onClick={() => anular(true)}>
            Sí, anular
          </button>
        </div>
      ) : (
        <div className="mt-1 -mb-2 -ml-2 flex gap-2 text-sm font-medium text-acento">
          {m.anulado_en ? (
            <Accion Icono={RotateCcw} nombre="Recuperar" ocupada={ocupada} alTocar={() => anular(false)} />
          ) : (
            <>
              <Accion Icono={Pencil} nombre="Editar" alTocar={alEditar} />
              <Accion Icono={Ban} nombre="Anular" alTocar={() => setConfirmando(true)} />
            </>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-alerta">
          {error}
        </p>
      )}
    </li>
  )
}

interface PropsAccion {
  Icono: typeof Pencil
  nombre: string
  ocupada?: boolean
  alTocar(): void
}

function Accion({ Icono, nombre, ocupada, alTocar }: PropsAccion) {
  return (
    <button type="button" className="flex min-h-11 items-center gap-2 px-2" disabled={ocupada} onClick={alTocar}>
      <Icono aria-hidden size={16} />
      {nombre}
    </button>
  )
}
