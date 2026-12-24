'use client'

import { useState, type FormEvent } from 'react'
import { limiteEn } from '@/lib/calculos'
import { mensajeDe } from '@/lib/datos/repositorio'
import { mesDe, primerDia } from '@/lib/fechas'
import { formatoMes, montoEditable } from '@/lib/formato'
import type { Categoria, Tipo } from '@/lib/tipos'
import { validarCategoria, validarMonto } from '@/lib/validacion'
import { Campo, CampoMonto } from './Campo'
import { useDatos } from './ProveedorDatos'

export function FormularioCategoria({ categoria, tipo, alCerrar }: { categoria: Categoria | null; tipo: Tipo; alCerrar(): void }) {
  const { datos, hoy, guardar } = useDatos()
  const mes = mesDe(hoy)
  const [id] = useState(() => categoria?.id ?? crypto.randomUUID())
  const [limiteAnterior] = useState(() => limiteEn(datos.presupuestos, id, mes))
  const [nombre, setNombre] = useState(categoria?.nombre ?? '')
  const [activa, setActiva] = useState(categoria?.activa ?? true)
  const [limite, setLimite] = useState(limiteAnterior === null ? '' : montoEditable(limiteAnterior))
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    const leido = limite.trim() === '' ? { valor: null } : validarMonto(limite)
    const problema = validarCategoria({ id, nombre, tipo }, datos.categorias) ?? ('error' in leido ? leido.error : null)
    setError(problema)
    if (problema || 'error' in leido) return
    const orden = categoria?.orden ?? Math.max(0, ...datos.categorias.filter((c) => c.tipo === tipo).map((c) => c.orden)) + 1
    setEnviando(true)
    try {
      await guardar(async (repo) => {
        await repo.guardarCategoria({ id, nombre: nombre.trim(), tipo, orden, activa })
        if (leido.valor !== limiteAnterior) {
          await repo.guardarPresupuesto({ categoria_id: id, desde_mes: primerDia(mes), limite: leido.valor })
        }
      })
      alCerrar()
    } catch (e) {
      setError(mensajeDe(e))
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      <h1 className="text-xl font-bold">
        {categoria ? 'Editar' : 'Nueva'} categoría de {tipo}
      </h1>
      <Campo etiqueta="Nombre">
        <input className="campo" maxLength={40} autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </Campo>
      {tipo === 'gasto' && (
        <CampoMonto etiqueta={`Límite mensual desde ${formatoMes(mes).toLowerCase()} (opcional)`} valor={limite} alCambiar={setLimite} />
      )}
      {categoria && (
        <label className="flex min-h-10 items-center gap-3">
          <input type="checkbox" className="size-5 accent-acento" checked={activa} onChange={(e) => setActiva(e.target.checked)} />
          Activa
        </label>
      )}
      {error && (
        <p role="alert" className="text-alerta">
          {error}
        </p>
      )}
      <Botones enviando={enviando} alCancelar={alCerrar} />
    </form>
  )
}

export function Botones({ enviando, alCancelar }: { enviando: boolean; alCancelar(): void }) {
  return (
    <div className="flex gap-3">
      <button type="button" className="boton-secundario flex-1" disabled={enviando} onClick={alCancelar}>
        Cancelar
      </button>
      <button type="submit" className="boton flex-1" disabled={enviando}>
        {enviando ? 'Guardando…' : 'Guardar'}
      </button>
    </div>
  )
}
