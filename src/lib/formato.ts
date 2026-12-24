import type { Fecha, Mes } from './tipos.ts'

const entero = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 })
const conCentimos = new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const compacto = new Intl.NumberFormat('es-CR', { notation: 'compact', maximumFractionDigits: 1 })
const fechaCorta = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const mesLargo = new Intl.DateTimeFormat('es-CR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const mesCorto = new Intl.DateTimeFormat('es-CR', { month: 'short', timeZone: 'UTC' })

/** Muestra los céntimos solo cuando los hay. */
export function formatoColones(monto: number): string {
  const absoluto = Math.abs(monto)
  const texto = (Number.isInteger(absoluto) ? entero : conCentimos).format(absoluto)
  return `${monto < 0 ? '−' : ''}₡${texto}`
}
export const formatoCompacto = (monto: number) => `₡${compacto.format(monto)}`

const enUtc = (fecha: Fecha) => new Date(`${fecha}T00:00:00Z`)
export const formatoFecha = (fecha: Fecha) => fechaCorta.format(enUtc(fecha))
export const formatoMesCorto = (mes: Mes) => mesCorto.format(enUtc(`${mes}-01`)).replace('.', '')
export function formatoMes(mes: Mes): string {
  const texto = mesLargo.format(enUtc(`${mes}-01`))
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/**
 * Lee un monto escrito por una persona. Una separación de tres dígitos son miles
 * ("12.450", "12,450", "12 450"); una o dos cifras al final son céntimos ("12450,5").
 */
export function leerMonto(texto: string): number | null {
  const partes = /^₡?\s*(\d+|\d{1,3}(?:([.,\s])\d{3})(?:\2\d{3})*)(?:([.,])(\d{1,2}))?$/.exec(texto.trim())
  if (!partes) return null
  const [, miles = '', separador, decimal, centimos = ''] = partes
  // "1.234.56": el mismo signo no puede separar miles y céntimos.
  if (decimal && decimal === separador) return null
  return Number(`${miles.replace(/\D/g, '')}.${centimos || '0'}`)
}

/** Texto para un campo editable: 1500.5 da "1500,5". */
export const montoEditable = (monto: number) => String(monto).replace('.', ',')
