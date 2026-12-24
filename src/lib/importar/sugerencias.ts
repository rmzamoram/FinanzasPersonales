import { normalizar } from '../historial.ts'
import type { Categoria, MedioPago, Tipo } from '../tipos.ts'

/** Conceptos que el banco pone solo y no dicen de qué fue el pago: no sirven para recordar. */
const GENERICA = /^(transferencia ?(sinpe|otra ?ent\w*)?|solicitud de fondos|sinpe( movil)?|pago|oficina central)?$/

/**
 * La parte útil de la descripción, sin el canal del banco:
 * "SINPE MOVIL OTRA ENT - Pago alquiler**" da "Pago alquiler".
 */
export function conceptoDe(descripcion: string): string {
  const sinCanal = descripcion
    .replace(/^.*?(?:SINPE|MOVIL|ENT|BANCOBCR?|AHORROS) - /, '')
    .replace(/^BNCR\//, '')
    .replace(/\/.*$/, '')
  return sinCanal
    .replace(/[*_]+/g, ' ')
    .replace(/^0-|-0$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s-]+|[\s-]+$/g, '')
}

/** Lo que se recuerda de una importación a otra. null = la descripción es genérica. */
export function claveDe(descripcion: string): string | null {
  const clave = normalizar(conceptoDe(descripcion))
    .replace(/[\d*#-]+/g, ' ')
    .replace(/\s+cri?$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
  return GENERICA.test(clave) || clave.length < 3 ? null : clave
}

/** Los bancos cortan los nombres distinto: "PEREZ SOTO ANA MA" y "PEREZ SOTO ANA MARIA". */
const LARGO_COMUN = 14
export const mismaPersona = (a: string, b: string) =>
  a === b || (a.length >= LARGO_COMUN && a.slice(0, LARGO_COMUN) === b.slice(0, LARGO_COMUN))

export function medioDe(descripcion: string, tipo: Tipo): MedioPago | null {
  if (/sinpe[- ]?tp/i.test(descripcion)) return 'Tarjeta de débito'
  if (/\bdtr\b|transferenc|solicitud de fondos/i.test(descripcion) && !/sinpe movil/i.test(descripcion)) return 'Transferencia'
  if (/sinpe movil/i.test(descripcion)) return 'SINPE Móvil'
  if (RETIRO.test(descripcion)) return 'Efectivo'
  if (tipo === 'ingreso' || /^nd ah|inversion/i.test(descripcion)) return null
  return 'Tarjeta de débito'
}

/** Pases a ahorro y pagos de tarjeta: mueven dinero propio, no son gasto. */
export const esAhorroOTarjeta = (descripcion: string) =>
  /fondo de inv|inversion en|pago (de )?tarjeta|pago tc\b/.test(normalizar(descripcion))

/** Transferencia en tiempo real enviada desde BCR: siempre va a otra cuenta propia. */
export const esPaseEntreBancos = (descripcion: string, tipo: Tipo) =>
  tipo === 'gasto' && /^dtr tiemporeal sinpe\b/i.test(descripcion)

export const RETIRO = /caj aut|cajero|retiro/i

/** Comercios y servicios comunes en Costa Rica. Vale la primera regla que coincide, y de ella la primera categoría que existe. */
const PALABRAS: Record<Tipo, [RegExp, ...string[]][]> = {
  gasto: [
    // El efectivo cuenta como gasto al retirarlo. Va a "Efectivo" si esa categoría existe.
    [RETIRO, 'Efectivo', 'Otros gastos'],
    [/uber ?eats|didi ?foods?|pedidos ?ya|rappi|comidas|restaurante|\bsoda\b|\bpops\b|coffee|\bcafe|empanad|pizza|burger|mc ?donald|\bkfc\b|taco|panaderia/, 'Comidas fuera'],
    [/uber|didi|\bgas\b|gasolin|servicentro|estacion de servicio|parqueo|peaje|sinpe[- ]?tp|autobus/, 'Transporte'],
    [/auto ?mercado|\bpali\b|mas x menos|mas ?por ?menos|walmart|price ?smart|mini ?super|mega ?super|super ?mercado|peri ?mercado|fresh market/, 'Supermercado'],
    [/farmacia|medic[oa]|clinica|hospital|optica|dental|laboratorio/, 'Salud'],
    [/\baya\b|\bcnfl\b|\biceele\b|\bjasec\b|\besph\b|coopelesca|acueducto/, 'Servicios públicos'],
    [/\bicetel\b|kolbi|liberty|\bclaro\b|telecable|\btigo\b|cabletica/, 'Internet y teléfono'],
    // El banco puede cortar la palabra.
    [/\balqui|hipoteca/, 'Alquiler', 'Vivienda'],
    [/netflix|spotify|disney|\bhbo|\bcine|apple\.com|steam|playstation|\bxbox/, 'Entretenimiento'],
    [/universidad|colegio|escuela|udemy|coursera/, 'Educación'],
    [/\bmoda\b|zapater|\bzara\b/, 'Ropa'],
  ],
  ingreso: [[/intereses ganados|ints ganados/, 'Otros ingresos']],
}

/** Busca por nombre: si la categoría se renombró o se desactivó, no sugiere nada. */
export function categoriaPorPalabras(descripcion: string, tipo: Tipo, categorias: readonly Categoria[]): string | null {
  const texto = normalizar(descripcion)
  const [, ...nombres] = PALABRAS[tipo].find(([patron]) => patron.test(texto)) ?? []
  for (const nombre of nombres) {
    const categoria = categorias.find((c) => c.activa && c.tipo === tipo && normalizar(c.nombre) === normalizar(nombre))
    if (categoria) return categoria.id
  }
  return null
}
