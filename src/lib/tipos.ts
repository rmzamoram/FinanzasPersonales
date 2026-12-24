/** Fecha de calendario, sin hora: AAAA-MM-DD. */
export type Fecha = string
/** Mes de calendario: AAAA-MM. */
export type Mes = string

export type Tipo = 'ingreso' | 'gasto'

/** Los mismos textos que acepta la columna movimientos.medio_pago. */
export const MEDIOS_PAGO = [
  'Efectivo',
  'Tarjeta de débito',
  'Tarjeta de crédito',
  'SINPE Móvil',
  'Transferencia',
] as const
export type MedioPago = (typeof MEDIOS_PAGO)[number]

export interface Categoria {
  id: string
  nombre: string
  tipo: Tipo
  orden: number
  activa: boolean
}

export interface Movimiento {
  id: string
  tipo: Tipo
  categoria_id: string
  /** Siempre positivo: el tipo indica si suma o resta. */
  monto: number
  fecha: Fecha
  detalle: string | null
  medio_pago: MedioPago | null
  /** null = vigente. */
  anulado_en: string | null
}

export type DatosMovimiento = Omit<Movimiento, 'anulado_en'>

export type MovimientoImportado = DatosMovimiento & {
  /** Identifica la línea del banco, para no cargarla dos veces. */
  referencia: string
}

/** Lo elegido antes para una descripción del banco. */
export interface ReglaImportacion {
  tipo: Tipo
  clave: string
  /** null = traspaso entre cuentas propias. */
  categoria_id: string | null
}

/** Rige desde su mes hasta la siguiente fila de la misma categoría. */
export interface Presupuesto {
  categoria_id: string
  /** Primer día del mes. */
  desde_mes: Fecha
  /** null = sin límite desde ese mes. */
  limite: number | null
}

export interface Datos {
  categorias: Categoria[]
  movimientos: Movimiento[]
  presupuestos: Presupuesto[]
}
