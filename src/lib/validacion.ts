import { esFecha } from './fechas.ts'
import { leerMonto } from './formato.ts'
import { normalizar } from './historial.ts'
import { MEDIOS_PAGO, type Categoria, type DatosMovimiento, type Tipo } from './tipos.ts'

/** Tope para atrapar errores de dedo. La base acepta más. */
export const MONTO_MAXIMO = 1_000_000_000

export function validarMonto(texto: string): { valor: number } | { error: string } {
  const valor = leerMonto(texto)
  if (valor === null) return { error: 'Escribí el monto en números, por ejemplo 12500.' }
  if (valor <= 0) return { error: 'El monto tiene que ser mayor que cero.' }
  if (valor > MONTO_MAXIMO) return { error: 'Ese monto es demasiado alto. Revisá los dígitos.' }
  return { valor }
}

export interface CamposMovimiento {
  tipo: Tipo
  monto: string
  fecha: string
  categoriaId: string
  detalle: string
  medioPago: string
}
export type ErroresMovimiento = Partial<Record<'monto' | 'fecha' | 'categoria', string>>
export type MovimientoValidado = Omit<DatosMovimiento, 'id'>

export function validarMovimiento(
  campos: CamposMovimiento,
  categorias: readonly Categoria[],
): { movimiento: MovimientoValidado } | { errores: ErroresMovimiento } {
  const errores: ErroresMovimiento = {}
  const monto = validarMonto(campos.monto)
  if ('error' in monto) errores.monto = monto.error
  if (!esFecha(campos.fecha)) errores.fecha = 'Indicá una fecha válida.'
  if (!categorias.some((c) => c.id === campos.categoriaId && c.tipo === campos.tipo)) {
    errores.categoria = 'Elegí una categoría.'
  }
  if ('error' in monto || Object.keys(errores).length > 0) return { errores }
  return {
    movimiento: {
      tipo: campos.tipo,
      categoria_id: campos.categoriaId,
      monto: monto.valor,
      fecha: campos.fecha,
      detalle: campos.detalle.trim() || null,
      medio_pago: MEDIOS_PAGO.find((m) => m === campos.medioPago) ?? null,
    },
  }
}

export function validarCategoria(categoria: Pick<Categoria, 'id' | 'nombre' | 'tipo'>, todas: readonly Categoria[]) {
  const nombre = normalizar(categoria.nombre)
  if (!nombre) return 'Escribí el nombre.'
  const repetida = todas.some((c) => c.id !== categoria.id && c.tipo === categoria.tipo && normalizar(c.nombre) === nombre)
  return repetida ? 'Ya existe una categoría con ese nombre.' : null
}
