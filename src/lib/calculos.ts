import { mesDe, primerDia, sumarMeses } from './fechas.ts'
import type { Categoria, Datos, Mes, Movimiento, Presupuesto, Tipo } from './tipos.ts'

/** Suma en céntimos enteros: con decimales, 0,1 + 0,2 no da 0,3. */
export const sumar = (montos: readonly number[]): number =>
  montos.reduce((total, monto) => total + Math.round(monto * 100), 0) / 100

export const vigentes = (movimientos: readonly Movimiento[]) => movimientos.filter((m) => m.anulado_en === null)

export interface Totales {
  ingresos: number
  gastos: number
  balance: number
  /** Gastos sobre ingresos. Puede pasar de 100. null = mes sin ingresos. */
  porcentaje: number | null
}

export function totalesDe(movimientos: readonly Movimiento[]): Totales {
  const de = (tipo: Tipo) => sumar(vigentes(movimientos).filter((m) => m.tipo === tipo).map((m) => m.monto))
  const ingresos = de('ingreso')
  const gastos = de('gasto')
  return {
    ingresos,
    gastos,
    balance: sumar([ingresos, -gastos]),
    porcentaje: ingresos > 0 ? Math.round((gastos / ingresos) * 100) : null,
  }
}

/** El límite que rige en un mes: la última fila que empieza en ese mes o antes. */
export function limiteEn(presupuestos: readonly Presupuesto[], categoriaId: string, mes: Mes): number | null {
  let vigente: Presupuesto | undefined
  for (const p of presupuestos) {
    if (p.categoria_id !== categoriaId || p.desde_mes > primerDia(mes)) continue
    if (!vigente || p.desde_mes > vigente.desde_mes) vigente = p
  }
  return vigente?.limite ?? null
}

export interface FilaCategoria {
  categoria: Categoria
  gastado: number
  limite: number | null
  /** null = sin límite. Negativo = pasado. */
  disponible: number | null
}

export interface ResumenMes extends Totales {
  categorias: FilaCategoria[]
}

export function resumirMes(datos: Datos, mes: Mes): ResumenMes {
  const delMes = vigentes(datos.movimientos).filter((m) => mesDe(m.fecha) === mes)
  const categorias = datos.categorias
    .filter((c) => c.tipo === 'gasto')
    .map((categoria): FilaCategoria => {
      const gastado = sumar(delMes.filter((m) => m.categoria_id === categoria.id).map((m) => m.monto))
      const limite = categoria.activa ? limiteEn(datos.presupuestos, categoria.id, mes) : null
      return { categoria, gastado, limite, disponible: limite === null ? null : sumar([limite, -gastado]) }
    })
    .filter((fila) => fila.gastado > 0 || fila.limite !== null)
    .sort((a, b) => b.gastado - a.gastado || a.categoria.orden - b.categoria.orden)

  return { ...totalesDe(delMes), categorias }
}

export interface MesComparado extends Totales {
  mes: Mes
}

/** Los últimos meses, del más viejo al más nuevo. */
export function compararMeses(datos: Datos, hasta: Mes, cantidad = 6): MesComparado[] {
  return Array.from({ length: cantidad }, (_, i) => {
    const mes = sumarMeses(hasta, i - cantidad + 1)
    return { mes, ...totalesDe(datos.movimientos.filter((m) => mesDe(m.fecha) === mes)) }
  })
}
