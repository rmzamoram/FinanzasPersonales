'use client'

import { useState, type FormEvent } from 'react'
import { mensajeDe } from '@/lib/datos/repositorio'
import { montoEditable } from '@/lib/formato'
import { MEDIOS_PAGO, type Movimiento, type Tipo } from '@/lib/tipos'
import { validarMovimiento, type CamposMovimiento, type ErroresMovimiento } from '@/lib/validacion'
import { Campo, CampoMonto } from './Campo'
import { Botones } from './FormularioCategoria'
import { useDatos } from './ProveedorDatos'

const TIPOS: { valor: Tipo; nombre: string }[] = [
  { valor: 'gasto', nombre: 'Gasto' },
  { valor: 'ingreso', nombre: 'Ingreso' },
]

/** Corrige un movimiento ya guardado. Los nuevos entran solo por los estados de cuenta. */
export function FormularioMovimiento({ movimiento, alCerrar }: { movimiento: Movimiento; alCerrar(): void }) {
  const { datos, guardar } = useDatos()
  const [campos, setCampos] = useState<CamposMovimiento>(() => ({
    tipo: movimiento.tipo,
    monto: montoEditable(movimiento.monto),
    fecha: movimiento.fecha,
    categoriaId: movimiento.categoria_id,
    detalle: movimiento.detalle ?? '',
    medioPago: movimiento.medio_pago ?? '',
  }))
  const [errores, setErrores] = useState<ErroresMovimiento>({})
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const cambiar = (cambio: Partial<CamposMovimiento>) => setCampos((previos) => ({ ...previos, ...cambio }))
  const opciones = datos.categorias.filter(
    (c) => c.tipo === campos.tipo && (c.activa || c.id === movimiento.categoria_id),
  )

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    const resultado = validarMovimiento(campos, datos.categorias)
    setErrores('errores' in resultado ? resultado.errores : {})
    setError(null)
    if ('errores' in resultado) return
    setEnviando(true)
    try {
      await guardar((repo) => repo.editarMovimiento({ id: movimiento.id, ...resultado.movimiento }))
      alCerrar()
    } catch (e) {
      setError(mensajeDe(e))
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      <h1 className="text-xl font-bold">Editar movimiento</h1>

      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="sr-only">Tipo</legend>
        {TIPOS.map(({ valor, nombre }) => (
          <label
            key={valor}
            className="boton-secundario cursor-pointer has-checked:border-acento has-checked:bg-acento has-checked:text-sobre-acento has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-acento"
          >
            <input
              type="radio"
              name="tipo"
              className="sr-only"
              checked={campos.tipo === valor}
              onChange={() => cambiar({ tipo: valor, categoriaId: '' })}
            />
            {nombre}
          </label>
        ))}
      </fieldset>

      <CampoMonto
        etiqueta="Monto (₡)"
        valor={campos.monto}
        alCambiar={(monto) => cambiar({ monto })}
        error={errores.monto}
      />
      <Campo etiqueta="Categoría" error={errores.categoria}>
        <select className="campo" value={campos.categoriaId} onChange={(e) => cambiar({ categoriaId: e.target.value })}>
          <option value="">Elegir</option>
          {opciones.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Fecha" error={errores.fecha}>
        <input className="campo" type="date" value={campos.fecha} onChange={(e) => cambiar({ fecha: e.target.value })} />
      </Campo>
      <Campo etiqueta="Detalle (opcional)">
        <input
          className="campo"
          maxLength={200}
          autoComplete="off"
          value={campos.detalle}
          onChange={(e) => cambiar({ detalle: e.target.value })}
        />
      </Campo>
      <Campo etiqueta="Medio de pago (opcional)">
        <select className="campo" value={campos.medioPago} onChange={(e) => cambiar({ medioPago: e.target.value })}>
          <option value="">Sin indicar</option>
          {MEDIOS_PAGO.map((medio) => (
            <option key={medio}>{medio}</option>
          ))}
        </select>
      </Campo>

      {error && (
        <p role="alert" className="text-alerta">
          {error}
        </p>
      )}
      <Botones enviando={enviando} alCancelar={alCerrar} />
    </form>
  )
}
