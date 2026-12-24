import { diaDelMes, hoyEnCostaRica, mesDe, primerDia, sumarMeses } from '../fechas.ts'
import type { Categoria, Datos, Fecha, MedioPago, Movimiento, ReglaImportacion, Tipo } from '../tipos.ts'
import { ErrorDatos, type Repositorio } from './repositorio.ts'

// Subir la versión cuando cambian los datos iniciales: quien ya abrió la app ve los nuevos.
const CLAVE_DATOS = 'finanzas-ejemplo-datos-v2'
const CLAVE_REGLAS = 'finanzas-ejemplo-reglas-v1'
const CLAVE_SESION = 'finanzas-ejemplo-sesion'

const categorias = (tipo: Tipo, nombres: string[]): Categoria[] =>
  nombres.map((nombre, i) => ({ id: `${tipo}-${i + 1}`, nombre, tipo, orden: i + 1, activa: true }))

/** Las mismas de sql/03_categorias.sql. */
export const CATEGORIAS: Categoria[] = [
  ...categorias('gasto', [
    'Vivienda',
    'Supermercado',
    'Servicios públicos',
    'Internet y teléfono',
    'Transporte',
    'Salud',
    'Comidas fuera',
    'Entretenimiento',
    'Ropa',
    'Educación',
    'Deudas',
    'Otros gastos',
  ]),
  ...categorias('ingreso', ['Salario', 'Ingresos extra', 'Otros ingresos']),
]

/** Montos inventados: seis meses hasta hoy. */
export function datosIniciales(hoy: Fecha): Datos {
  const actual = mesDe(hoy)
  const movimientos: Movimiento[] = []
  const agregar = (fecha: Fecha, categoria_id: string, monto: number, detalle: string, medio_pago: MedioPago) => {
    if (fecha > hoy) return
    movimientos.push({
      id: `m${movimientos.length + 1}`,
      tipo: categoria_id.startsWith('ingreso') ? 'ingreso' : 'gasto',
      categoria_id,
      monto,
      fecha,
      detalle,
      medio_pago,
      anulado_en: null,
    })
  }
  for (let i = 5; i >= 0; i--) {
    const mes = sumarMeses(actual, -i)
    const vuelta = i * 1000
    agregar(diaDelMes(mes, 1), 'ingreso-1', 600000, 'Salario de ejemplo', 'Transferencia')
    if (i % 2 === 1) agregar(diaDelMes(mes, 12), 'ingreso-2', 75000, 'Trabajo extra', 'SINPE Móvil')
    agregar(diaDelMes(mes, 1), 'gasto-1', 180000, 'Alquiler', 'Transferencia')
    agregar(diaDelMes(mes, 1), 'gasto-4', 28500, 'Internet', 'Tarjeta de débito')
    agregar(diaDelMes(mes, 1), 'gasto-2', 42350.5 + vuelta, 'Compra del mes', 'Tarjeta de crédito')
    agregar(diaDelMes(mes, 2), 'gasto-5', 25000 + vuelta, 'Combustible', 'Tarjeta de débito')
    agregar(diaDelMes(mes, 5), 'gasto-3', 21000 + vuelta, 'Electricidad', 'SINPE Móvil')
    agregar(diaDelMes(mes, 9), 'gasto-7', 14500 + vuelta, 'Almuerzo', 'Tarjeta de crédito')
    agregar(diaDelMes(mes, 16), 'gasto-2', 38000 + vuelta, 'Feria y supermercado', 'Efectivo')
  }
  return {
    categorias: CATEGORIAS,
    movimientos,
    presupuestos: [
      { categoria_id: 'gasto-2', desde_mes: primerDia(sumarMeses(actual, -5)), limite: 100000 },
      { categoria_id: 'gasto-7', desde_mes: primerDia(sumarMeses(actual, -5)), limite: 12000 },
    ],
  }
}

/** Reemplaza el elemento que cumple la condición o lo agrega al final. */
function guardarEn<T>(lista: T[], nuevo: T, esElMismo: (otro: T) => boolean): T[] {
  return lista.some(esElMismo) ? lista.map((otro) => (esElMismo(otro) ? nuevo : otro)) : [...lista, nuevo]
}

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function crearRepositorioEjemplo(almacen: () => Almacen = () => localStorage): Repositorio {
  const leer = (): Datos => {
    const guardado = almacen().getItem(CLAVE_DATOS)
    return guardado ? (JSON.parse(guardado) as Datos) : datosIniciales(hoyEnCostaRica())
  }
  const leerReglas = () => JSON.parse(almacen().getItem(CLAVE_REGLAS) ?? '[]') as ReglaImportacion[]
  const referenciaDe = (m: Movimiento) => (m as { referencia?: string }).referencia
  const cambiar = (cambio: (datos: Datos) => Partial<Datos>) => {
    const datos = leer()
    almacen().setItem(CLAVE_DATOS, JSON.stringify({ ...datos, ...cambio(datos) }))
  }
  const cambiarMovimiento = (id: string, cambios: Partial<Movimiento>) =>
    cambiar(({ movimientos }) => {
      const previo = movimientos.find((m) => m.id === id)
      if (!previo) throw new ErrorDatos('El movimiento no existe o no es tuyo.')
      return { movimientos: guardarEn(movimientos, { ...previo, ...cambios }, (m) => m.id === id) }
    })

  return {
    esEjemplo: true,
    haySesion: async () => almacen().getItem(CLAVE_SESION) === '1',
    iniciarSesion: async () => almacen().setItem(CLAVE_SESION, '1'),
    cerrarSesion: async () => almacen().removeItem(CLAVE_SESION),
    leerDatos: async () => leer(),
    editarMovimiento: async ({ id, ...cambios }) => cambiarMovimiento(id, cambios),
    anularMovimiento: async (id, anulado) =>
      cambiarMovimiento(id, { anulado_en: anulado ? new Date().toISOString() : null }),
    guardarCategoria: async (categoria) =>
      cambiar((d) => ({ categorias: guardarEn(d.categorias, categoria, (c) => c.id === categoria.id) })),
    guardarPresupuesto: async (nuevo) =>
      cambiar((d) => ({
        presupuestos: guardarEn(
          d.presupuestos,
          nuevo,
          (p) => p.categoria_id === nuevo.categoria_id && p.desde_mes === nuevo.desde_mes,
        ),
      })),
    leerImportacion: async () => ({
      importados: leer().movimientos.flatMap((m) => {
        const referencia = referenciaDe(m)
        return referencia ? [{ id: m.id, referencia }] : []
      }),
      reglas: leerReglas(),
    }),
    importar: async (nuevos, reglas) => {
      cambiar(({ movimientos }) => {
        const guardadas = new Set(movimientos.map(referenciaDe))
        return {
          movimientos: [
            ...movimientos,
            ...nuevos.filter((m) => !guardadas.has(m.referencia)).map((m) => ({ ...m, anulado_en: null })),
          ],
        }
      })
      const todas = reglas.reduce(
        (lista, regla) => guardarEn(lista, regla, (r) => r.tipo === regla.tipo && r.clave === regla.clave),
        leerReglas(),
      )
      almacen().setItem(CLAVE_REGLAS, JSON.stringify(todas))
    },
  }
}
