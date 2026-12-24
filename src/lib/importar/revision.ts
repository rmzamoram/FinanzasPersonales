import { vigentes } from '../calculos.ts'
import type { Datos, Fecha, MedioPago, MovimientoImportado, ReglaImportacion } from '../tipos.ts'
import type { Banco, EstadoCuenta, MovimientoBanco } from './bancos.ts'
import { categoriaPorPalabras, claveDe, conceptoDe, esAhorroOTarjeta, esPaseEntreBancos, medioDe, mismaPersona, RETIRO } from './sugerencias.ts'

/** Además de estas, una elección puede ser el id de una categoría. */
export const POR_DECIDIR = ''
export const TRASPASO = 'traspaso'
export const NO_IMPORTAR = 'no-importar'

/** No cambia al elegir: así la fila no se mueve de lugar mientras se revisa. */
export type Grupo = 'decidir' | 'repetidos' | 'listos' | 'traspasos'

export interface FilaRevision {
  id: string
  banco: Banco
  movimiento: MovimientoBanco
  clave: string | null
  medio: MedioPago | null
  grupo: Grupo
  eleccion: string
  /** Lo que escribe la persona: a quién o para qué. */
  nota: string
  /** Traspaso emparejado entre bancos: el nombre que trae es el de la persona dueña de las cuentas. */
  nombrePropio: boolean
  /** La eligió la persona, no la app. */
  tocada: boolean
}

export interface DatosImportacion {
  /** Movimientos que ya vinieron de un estado de cuenta, también los anulados. */
  importados: { id: string; referencia: string }[]
  reglas: ReglaImportacion[]
}

const dias = (a: Fecha, b: Fecha) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000

/** Un débito en un banco y un crédito igual en otro, con dos días de margen como máximo. */
function emparejarTraspasos(filas: readonly FilaRevision[]): Set<FilaRevision> {
  const pares = new Set<FilaRevision>()
  const deTransferencia = filas.filter((f) => f.medio === 'Transferencia' || f.medio === 'SINPE Móvil' || f.medio === null)
  for (const salida of deTransferencia) {
    if (salida.movimiento.tipo !== 'gasto') continue
    const entrada = deTransferencia
      .filter(
        (f) =>
          f.movimiento.tipo === 'ingreso' &&
          f.banco !== salida.banco &&
          !pares.has(f) &&
          f.movimiento.monto === salida.movimiento.monto &&
          dias(f.movimiento.fecha, salida.movimiento.fecha) <= 2,
      )
      .sort((a, b) => dias(a.movimiento.fecha, salida.movimiento.fecha) - dias(b.movimiento.fecha, salida.movimiento.fecha))[0]
    if (!entrada) continue
    pares.add(salida).add(entrada)
    // Un SINPE Móvil pudo ir a otra persona que después lo devolvió: ese nombre es ajeno.
    if (salida.medio === 'SINPE Móvil' || entrada.medio === 'SINPE Móvil') continue
    for (const fila of [salida, entrada]) fila.nombrePropio = fila.medio === 'Transferencia' && fila.clave !== null
  }
  return pares
}

function reglaPara(fila: FilaRevision, reglas: readonly ReglaImportacion[]): ReglaImportacion | undefined {
  const { clave, movimiento } = fila
  if (!clave) return undefined
  return (
    reglas.find((r) => r.tipo === movimiento.tipo && r.clave === clave) ??
    // El nombre propio vale para los dos sentidos: entra a un banco y sale de otro.
    reglas.find((r) => r.categoria_id === null && mismaPersona(r.clave, clave))
  )
}

export function prepararRevision(estados: readonly EstadoCuenta[], datos: Datos, importacion: DatosImportacion) {
  const yaImportadas = new Set(importacion.importados.map((m) => m.referencia))
  const idsImportados = new Set(importacion.importados.map((m) => m.id))
  const vistas = new Set<string>()
  let yaRegistrados = 0
  const filas: FilaRevision[] = []
  for (const { banco, movimientos } of estados) {
    for (const movimiento of movimientos) {
      if (vistas.has(movimiento.referencia)) continue
      vistas.add(movimiento.referencia)
      if (yaImportadas.has(movimiento.referencia)) {
        yaRegistrados++
        continue
      }
      filas.push({
        id: crypto.randomUUID(),
        banco,
        movimiento,
        clave: claveDe(movimiento.descripcion),
        medio: medioDe(movimiento.descripcion, movimiento.tipo),
        grupo: 'decidir',
        eleccion: POR_DECIDIR,
        nota: '',
        nombrePropio: false,
        tocada: false,
      })
    }
  }

  // Cada movimiento cargado a mano explica una sola línea del banco.
  const aMano = vigentes(datos.movimientos).filter((m) => !idsImportados.has(m.id))
  const pares = emparejarTraspasos(filas)
  // El nombre de un traspaso emparejado es el propio: vale para los que quedaron sin pareja.
  const propias = filas.flatMap((f) => (f.nombrePropio && f.clave ? [f.clave] : []))
  const activas = new Set(datos.categorias.filter((c) => c.activa).map((c) => c.id))

  for (const fila of filas) {
    const { movimiento } = fila
    const poner = (grupo: Grupo, eleccion: string) => Object.assign(fila, { grupo, eleccion })
    const esPropia = fila.clave !== null && propias.some((p) => mismaPersona(p, fila.clave ?? ''))
    const regla = reglaPara(fila, importacion.reglas)
    const repetido = aMano.findIndex(
      (m) => m.tipo === movimiento.tipo && m.monto === movimiento.monto && dias(m.fecha, movimiento.fecha) <= 3,
    )
    if (repetido >= 0) {
      aMano.splice(repetido, 1)
      poner('repetidos', NO_IMPORTAR)
    } else if (regla?.categoria_id && activas.has(regla.categoria_id)) poner('listos', regla.categoria_id)
    else if (
      regla?.categoria_id === null ||
      pares.has(fila) ||
      esPropia ||
      esAhorroOTarjeta(movimiento.descripcion) ||
      esPaseEntreBancos(movimiento.descripcion, movimiento.tipo)
    ) {
      poner('traspasos', TRASPASO)
    } else {
      const sugerida = categoriaPorPalabras(movimiento.descripcion, movimiento.tipo, datos.categorias)
      if (sugerida) poner('listos', sugerida)
    }
  }
  filas.sort((a, b) => a.movimiento.fecha.localeCompare(b.movimiento.fecha))
  return { filas, yaRegistrados }
}

/** Cambia una fila y las parecidas que la persona todavía no tocó. */
export function elegir(filas: readonly FilaRevision[], id: string, eleccion: string): FilaRevision[] {
  const origen = filas.find((f) => f.id === id)
  if (!origen) return [...filas]
  const parecida = ({ clave, movimiento, tocada, grupo }: FilaRevision) => {
    if (tocada || grupo === 'repetidos' || !clave || !origen.clave || eleccion === NO_IMPORTAR) return false
    if (eleccion === TRASPASO) return mismaPersona(clave, origen.clave)
    return clave === origen.clave && movimiento.tipo === origen.movimiento.tipo
  }
  return filas.map((f) => (f.id === id ? { ...f, eleccion, tocada: true } : parecida(f) ? { ...f, eleccion } : f))
}

const esCategoria = (eleccion: string) => ![POR_DECIDIR, TRASPASO, NO_IMPORTAR].includes(eleccion)

export const porGuardar = (filas: readonly FilaRevision[]) => filas.filter((f) => esCategoria(f.eleccion))

/** Lo escrito por la persona va primero; después, lo que dice el estado de cuenta. */
export function detalleDe({ nota, clave, movimiento: { descripcion } }: FilaRevision): string {
  const delBanco = clave ? conceptoDe(descripcion) : descripcion
  const partes = [nota.trim(), RETIRO.test(descripcion) ? 'Retiro de cajero' : '', delBanco]
  return partes.filter(Boolean).join(' · ').slice(0, 200)
}

export function movimientosDe(filas: readonly FilaRevision[]): MovimientoImportado[] {
  return porGuardar(filas).map((fila) => ({
    id: fila.id,
    tipo: fila.movimiento.tipo,
    categoria_id: fila.eleccion,
    monto: fila.movimiento.monto,
    fecha: fila.movimiento.fecha,
    detalle: detalleDe(fila),
    medio_pago: fila.medio,
    referencia: fila.movimiento.referencia,
  }))
}

/** Recuerda lo que eligió la persona y los nombres de los traspasos emparejados. Si eligió dos cosas para la misma clave, vale la última. */
export function reglasDe(filas: readonly FilaRevision[]): ReglaImportacion[] {
  const reglas = new Map<string, ReglaImportacion>()
  for (const { tocada, clave, eleccion, movimiento, nombrePropio } of filas) {
    const propia = nombrePropio && eleccion === TRASPASO
    if ((!tocada && !propia) || !clave || (eleccion !== TRASPASO && !esCategoria(eleccion))) continue
    const { tipo } = movimiento
    reglas.set(`${tipo}|${clave}`, { tipo, clave, categoria_id: eleccion === TRASPASO ? null : eleccion })
  }
  return [...reglas.values()]
}
