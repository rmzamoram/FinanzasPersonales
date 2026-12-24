'use client'

import { FileUp } from 'lucide-react'
import Link from 'next/link'
import { useState, type ChangeEvent } from 'react'
import { Campo } from '@/componentes/Campo'
import { useDatos } from '@/componentes/ProveedorDatos'
import { obtenerRepositorio } from '@/lib/datos'
import { mensajeDe } from '@/lib/datos/repositorio'
import { formatoColones, formatoFecha } from '@/lib/formato'
import { ErrorLectura, leerEstado, type EstadoCuenta } from '@/lib/importar/bancos'
import { ErrorClave, leerPdf } from '@/lib/importar/pdf'
import {
  elegir,
  movimientosDe,
  NO_IMPORTAR,
  POR_DECIDIR,
  porGuardar,
  prepararRevision,
  reglasDe,
  TRASPASO,
  type FilaRevision,
  type Grupo,
} from '@/lib/importar/revision'

const GRUPOS: { grupo: Grupo; titulo: string }[] = [
  { grupo: 'decidir', titulo: 'Por decidir' },
  { grupo: 'repetidos', titulo: 'Quizá ya los registraste' },
  { grupo: 'listos', titulo: 'Con categoría sugerida' },
  { grupo: 'traspasos', titulo: 'Entre tus cuentas o a ahorro' },
]

interface Aviso {
  archivo: string
  texto: string
  esError: boolean
}

const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

export default function PaginaImportar() {
  const { datos, guardar } = useDatos()
  const [estados, setEstados] = useState<EstadoCuenta[]>([])
  const [filas, setFilas] = useState<FilaRevision[]>([])
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const [clave, setClave] = useState('')
  const [pideClave, setPideClave] = useState(false)
  const [ocupada, setOcupada] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardados, setGuardados] = useState<number | null>(null)

  async function leer(evento: ChangeEvent<HTMLInputElement>) {
    const campo = evento.currentTarget
    const archivos = [...(campo.files ?? [])]
    if (archivos.length === 0) return
    setOcupada(true)
    setError(null)
    setGuardados(null)
    const nuevos: EstadoCuenta[] = []
    const resultados: Aviso[] = []
    let faltaClave = false
    for (const archivo of archivos) {
      try {
        const estado = leerEstado(await leerPdf(archivo, clave))
        nuevos.push(estado)
        const leidos = cuenta(estado.movimientos.length, 'movimiento', 'movimientos')
        resultados.push({ archivo: archivo.name, texto: `${estado.banco}: ${leidos}. Cuadra con los totales.`, esError: false })
      } catch (e) {
        if (e instanceof ErrorClave) faltaClave = true
        if (!(e instanceof ErrorLectura)) console.error('No se pudo leer el archivo', e)
        const texto = e instanceof ErrorLectura ? e.message : 'No se pudo leer el archivo.'
        resultados.push({ archivo: archivo.name, texto, esError: true })
      }
    }
    // Permite volver a elegir el mismo archivo.
    campo.value = ''
    setPideClave(faltaClave)
    setAvisos(resultados)
    try {
      if (nuevos.length > 0) {
        const todos = [...estados, ...nuevos]
        const revision = prepararRevision(todos, datos, await obtenerRepositorio().leerImportacion())
        // Al sumar otro archivo se conserva lo ya elegido.
        const previas = new Map(filas.map((f) => [f.movimiento.referencia, f]))
        setFilas(
          revision.filas.map((f) => {
            const previa = previas.get(f.movimiento.referencia)
            return previa?.tocada ? previa : { ...f, nota: previa?.nota ?? '' }
          }),
        )
        setEstados(todos)
        if (revision.yaRegistrados > 0) {
          const texto = `${cuenta(revision.yaRegistrados, 'movimiento ya estaba importado', 'movimientos ya estaban importados')}.`
          setAvisos([...resultados, { archivo: 'Repetidos', texto, esError: false }])
        }
      }
    } catch (e) {
      setError(mensajeDe(e))
    }
    setOcupada(false)
  }

  async function guardarTodo() {
    setOcupada(true)
    setError(null)
    const nuevos = movimientosDe(filas)
    try {
      await guardar((repo) => repo.importar(nuevos, reglasDe(filas)))
      setGuardados(nuevos.length)
      // Quedan a la vista solo los que faltan decidir.
      setFilas((previas) => previas.filter((f) => f.eleccion === POR_DECIDIR))
      setAvisos([])
      window.scrollTo(0, 0)
    } catch (e) {
      setError(mensajeDe(e))
    }
    setOcupada(false)
  }

  const listas = porGuardar(filas).length
  const pendientes = filas.filter((f) => f.eleccion === POR_DECIDIR).length

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Importar estado de cuenta</h1>
      <p role="status" className={guardados === null ? 'sr-only' : 'tarjeta p-4 font-medium text-acento'}>
        {guardados !== null && `${cuenta(guardados, 'movimiento guardado', 'movimientos guardados')}.`}
      </p>

      <label
        className={`boton w-full cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-acento ${ocupada ? 'opacity-60' : ''}`}
      >
        <FileUp aria-hidden size={18} />
        {ocupada ? 'Un momento…' : 'Elegir archivos PDF'}
        <input type="file" accept="application/pdf,.pdf" multiple className="sr-only" disabled={ocupada} onChange={leer} />
      </label>
      <p className="text-sm text-tenue">
        BCR, Banco Nacional y DaviBank. Elegilos juntos para detectar los traspasos. Los archivos no salen de este
        dispositivo.
      </p>
      {pideClave && (
        <Campo etiqueta="Contraseña del PDF">
          <input className="campo" type="password" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value)} />
        </Campo>
      )}

      {avisos.length > 0 && (
        <ul className="tarjeta divide-y divide-borde" aria-live="polite">
          {avisos.map(({ archivo, texto, esError }, i) => (
            <li key={i} className="p-4 text-sm">
              <p className="font-medium wrap-anywhere">{archivo}</p>
              <p className={esError ? 'text-alerta' : 'text-tenue'}>{texto}</p>
            </li>
          ))}
        </ul>
      )}

      {GRUPOS.map(({ grupo, titulo }) => {
        const delGrupo = filas.filter((f) => f.grupo === grupo)
        if (delGrupo.length === 0) return null
        return (
          <details key={grupo} open={grupo === 'decidir' || grupo === 'repetidos'} className="tarjeta">
            <summary className="min-h-12 cursor-pointer p-4 font-semibold">
              {titulo} ({delGrupo.length})
            </summary>
            <ul className="divide-y divide-borde border-t border-borde">
              {delGrupo.map((fila) => (
                <Fila
                  key={fila.id}
                  fila={fila}
                  alElegir={(eleccion) => setFilas((previas) => elegir(previas, fila.id, eleccion))}
                  alAnotar={(nota) => setFilas((previas) => previas.map((f) => (f.id === fila.id ? { ...f, nota } : f)))}
                />
              ))}
            </ul>
          </details>
        )
      })}

      {error && (
        <p role="alert" className="text-alerta">
          {error}
        </p>
      )}
      {filas.length > 0 && (
        <div className="tarjeta sticky bottom-20 space-y-2 p-3 shadow-lg">
          {pendientes > 0 && (
            <p className="text-center text-sm text-tenue">
              {cuenta(pendientes, 'por decidir no se guarda', 'por decidir no se guardan')}
            </p>
          )}
          <button type="button" className="boton w-full" disabled={ocupada || listas === 0} onClick={guardarTodo}>
            Guardar {cuenta(listas, 'movimiento', 'movimientos')}
          </button>
        </div>
      )}
      {guardados !== null && (
        <Link href="/historial" className="boton-secundario w-full">
          Ver historial
        </Link>
      )}
    </div>
  )
}

interface PropsFila {
  fila: FilaRevision
  alElegir(eleccion: string): void
  alAnotar(nota: string): void
}

function Fila({ fila: { banco, movimiento: m, eleccion, medio, nota }, alElegir, alAnotar }: PropsFila) {
  const { datos } = useDatos()
  // En estos el banco casi nunca dice a quién fue. Lo que no se guarda no lleva detalle.
  const conNota = (medio === 'SINPE Móvil' || medio === 'Transferencia') && eleccion !== TRASPASO && eleccion !== NO_IMPORTAR
  return (
    <li className="space-y-2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium wrap-anywhere">{m.descripcion}</p>
          <p className="text-sm text-tenue">
            {[formatoFecha(m.fecha), banco, medio].filter(Boolean).join(' · ')}
          </p>
        </div>
        <p className="shrink-0 font-semibold tabular-nums">
          {m.tipo === 'ingreso' ? '+' : '−'}
          {formatoColones(m.monto)}
        </p>
      </div>
      <select
        className="campo"
        aria-label={`Categoría de ${m.descripcion}, ${formatoColones(m.monto)}`}
        value={eleccion}
        onChange={(e) => alElegir(e.target.value)}
      >
        <option value={POR_DECIDIR}>Por decidir</option>
        <optgroup label={m.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'}>
          {datos.categorias
            .filter((c) => c.tipo === m.tipo && (c.activa || c.id === eleccion))
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
        </optgroup>
        <optgroup label="No cuenta">
          <option value={TRASPASO}>Traspaso o ahorro</option>
          <option value={NO_IMPORTAR}>No importar</option>
        </optgroup>
      </select>
      {conNota && (
        <input
          className="campo"
          aria-label={`Detalle de ${m.descripcion}, ${formatoColones(m.monto)}`}
          placeholder="Persona, teléfono o motivo"
          maxLength={80}
          autoComplete="off"
          value={nota}
          onChange={(e) => alAnotar(e.target.value)}
        />
      )}
    </li>
  )
}
