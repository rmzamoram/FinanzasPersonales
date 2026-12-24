import type { Fecha, Mes } from './tipos.ts'

/** Costa Rica usa UTC-6 todo el año, sin horario de verano. */
export const hoyEnCostaRica = (ahora: Date = new Date()): Fecha =>
  new Date(ahora.getTime() - 6 * 3_600_000).toISOString().slice(0, 10)

export const mesDe = (fecha: Fecha): Mes => fecha.slice(0, 7)
export const primerDia = (mes: Mes): Fecha => `${mes}-01`

export function sumarMeses(mes: Mes, cantidad: number): Mes {
  const [anio = 0, numero = 1] = mes.split('-').map(Number)
  const total = anio * 12 + (numero - 1) + cantidad
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`
}

export function ultimoDia(mes: Mes): number {
  const [anio = 0, numero = 1] = mes.split('-').map(Number)
  return new Date(Date.UTC(anio, numero, 0)).getUTCDate()
}

/** El día pedido dentro del mes; en meses más cortos, el último. */
export const diaDelMes = (mes: Mes, dia: number): Fecha =>
  `${mes}-${String(Math.min(dia, ultimoDia(mes))).padStart(2, '0')}`

/** Rechaza formatos raros y fechas que no existen, como 2026-02-30. */
export function esFecha(texto: string): boolean {
  const partes = /^(\d{4}-\d{2})-(\d{2})$/.exec(texto)
  if (!partes) return false
  const mes = partes[1] as string
  const numero = Number(mes.slice(5))
  const dia = Number(partes[2])
  return texto >= '2000-01-01' && texto <= '2100-12-31' && numero >= 1 && numero <= 12 && dia >= 1 && dia <= ultimoDia(mes)
}
