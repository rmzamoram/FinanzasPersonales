import { esFecha } from '../fechas.ts'
import type { Fecha, Tipo } from '../tipos.ts'
import { textoDe, type Linea, type Palabra } from './lineas.ts'

export type Banco = 'BCR' | 'Banco Nacional' | 'DaviBank'

export interface MovimientoBanco {
  /** Día de la operación. El banco puede registrarla días después. */
  fecha: Fecha
  tipo: Tipo
  monto: number
  descripcion: string
  /** Identifica la línea: la misma en otro archivo da la misma referencia. */
  referencia: string
}

export interface EstadoCuenta {
  banco: Banco
  movimientos: MovimientoBanco[]
}

/** Error cuyo mensaje se le puede mostrar a la persona tal cual. */
export class ErrorLectura extends Error {}

interface Fila {
  /** Fecha en que el banco registró la operación: AAAA-MM-DD, o MM-DD si no trae año. */
  registrada: string
  operacion: Fecha | null
  documento: string
  descripcion: string
  /** En céntimos. */
  monto: number
  saldo: number | null
  /** Borde derecho del monto. */
  x: number
}

const MONTO = /^-?\d{1,3}(?:,\d{3})*\.\d{2}[+-]?$/
/** En céntimos enteros, para que las sumas sean exactas. */
const centimos = (texto: string) => Math.round(Number(texto.replace(/[,+]|-$/g, '')) * 100)
const pesos = (valor: number) => (valor / 100).toLocaleString('es-CR', { minimumFractionDigits: 2 })
const unir = (palabras: readonly Palabra[]) => palabras.map((p) => p.texto).join(' ')

/** "14-11-26" o "14/11/2026" a AAAA-MM-DD. */
function leerFecha(texto: string): Fecha | null {
  const [, dia, mes, anio = ''] = /^(\d{2})[-/](\d{2})[-/](\d{4}|\d{2})$/.exec(texto) ?? []
  const fecha = `${anio.length === 2 ? `20${anio}` : anio}-${mes}-${dia}`
  return esFecha(fecha) ? fecha : null
}

const dias = (fecha: Fecha) => Date.parse(`${fecha}T00:00:00Z`) / 86_400_000

/** Completa el año de "MM-DD" con el que queda más cerca de otra fecha del mismo estado. */
export function conAnio(mesDia: string, cercana: Fecha): Fecha {
  const anio = Number(cercana.slice(0, 4))
  const opciones = [anio - 1, anio, anio + 1].map((a) => `${a}-${mesDia}`).filter(esFecha)
  const distancia = (f: Fecha) => Math.abs(dias(f) - dias(cercana))
  const mejor = opciones.sort((a, b) => distancia(a) - distancia(b))[0]
  if (!mejor) throw new ErrorLectura(`El archivo trae una fecha que no existe: ${mesDia}.`)
  return mejor
}

/**
 * Lee las filas de movimientos. Una descripción larga sigue en la línea de abajo:
 * se une si está cerca y dentro de la columna de la descripción.
 */
function leerFilas(lineas: readonly Linea[], leer: (palabras: Palabra[]) => { fila: Fila; desde: number } | null): Fila[] {
  const filas: Fila[] = []
  let previa: { linea: Linea; fila: Fila; desde: number; hasta: number } | null = null
  for (const linea of lineas) {
    const leida = leer(linea.palabras)
    if (leida) {
      const hasta = linea.palabras.find((p) => MONTO.test(p.texto))?.x0 ?? Infinity
      filas.push(leida.fila)
      previa = { linea, hasta, ...leida }
      continue
    }
    const deLaDescripcion = linea.palabras.filter((p) => !/^[+-]$/.test(p.texto))
    const sigue =
      previa !== null &&
      linea.pagina === previa.linea.pagina &&
      linea.y - previa.linea.y < Math.max(linea.alto, previa.linea.alto) * 1.8 &&
      deLaDescripcion.every((p) => p.x0 >= (previa?.desde ?? 0) - linea.alto && p.x1 <= (previa?.hasta ?? 0) && !MONTO.test(p.texto))
    if (previa && sigue && deLaDescripcion.length > 0) {
      previa.fila.descripcion += ` ${unir(deLaDescripcion)}`
      previa.linea = linea
    } else if (deLaDescripcion.length > 0) previa = null
  }
  return filas
}

interface Totales {
  anterior: number
  debitos: number
  creditos: number
  final: number
}

function noCuadra(banco: Banco, detalle: string): ErrorLectura {
  return new ErrorLectura(`Lo leído no cuadra con los totales de ${banco}, así que no se importa. ${detalle}`)
}

const suma = (filas: readonly Fila[], tipos: readonly Tipo[], tipo: Tipo) =>
  filas.reduce((total, fila, i) => (tipos[i] === tipo ? total + fila.monto : total), 0)

/** Compara lo leído con los totales impresos. Si falta o sobra una línea, no se importa nada. */
function revisarTotales(banco: Banco, filas: readonly Fila[], tipos: readonly Tipo[], totales: Totales) {
  const debitos = suma(filas, tipos, 'gasto')
  const creditos = suma(filas, tipos, 'ingreso')
  if (debitos !== totales.debitos) {
    throw noCuadra(banco, `Débitos leídos: ${pesos(debitos)}. En el estado: ${pesos(totales.debitos)}.`)
  }
  if (creditos !== totales.creditos) {
    throw noCuadra(banco, `Créditos leídos: ${pesos(creditos)}. En el estado: ${pesos(totales.creditos)}.`)
  }
  if (totales.anterior + creditos - debitos !== totales.final) throw noCuadra(banco, 'El saldo final no coincide.')
}

/** Cada saldo dice si la línea sumó o restó, sin depender del signo ni de la columna. */
function tiposPorSaldo(banco: Banco, filas: readonly Fila[], anterior: number): Tipo[] {
  let saldo = anterior
  return filas.map((fila) => {
    const cambio = (fila.saldo ?? 0) - saldo
    if (Math.abs(cambio) !== fila.monto) {
      throw noCuadra(banco, `Falla en la línea del documento ${fila.documento}: el saldo no corresponde al monto.`)
    }
    saldo = fila.saldo ?? 0
    return cambio < 0 ? 'gasto' : 'ingreso'
  })
}

function terminar(banco: Banco, filas: readonly Fila[], tipos: readonly Tipo[]): EstadoCuenta {
  const vistas = new Map<string, number>()
  // Para completar años: la fecha con año más cercana en el archivo, o la primera que haya.
  let cercana = filas.find((f) => f.operacion)?.operacion ?? null
  const movimientos = filas.map((fila, i): MovimientoBanco => {
    cercana = fila.operacion ?? cercana
    const { registrada } = fila
    if (registrada.length !== 10 && !cercana) throw new ErrorLectura('El archivo no dice de qué año es.')
    const registro = registrada.length === 10 ? registrada : conAnio(registrada, cercana ?? '')
    const tipo = tipos[i] as Tipo
    const base = `${banco}|${registro}|${fila.documento}|${tipo}|${(fila.monto / 100).toFixed(2)}`
    // Dos líneas idénticas en un mismo archivo son dos operaciones.
    const veces = (vistas.get(base) ?? 0) + 1
    vistas.set(base, veces)
    return {
      fecha: fila.operacion ?? registro,
      tipo,
      monto: fila.monto / 100,
      descripcion: fila.descripcion.replace(/\s+/g, ' ').trim(),
      referencia: veces === 1 ? base : `${base}|${veces}`,
    }
  })
  return { banco, movimientos: movimientos.filter((m) => m.monto > 0) }
}

/** Fecha, contable, tarjeta (a veces), documento, concepto y un monto en una de dos columnas. */
function leerBcr(lineas: readonly Linea[]): EstadoCuenta {
  const filas = leerFilas(lineas, (palabras) => {
    const fechas = palabras.slice(0, 2).map((p) => leerFecha(p.texto))
    const ultima = palabras.at(-1)
    const [operacion, registrada] = fechas
    if (!operacion || !registrada || !ultima || !MONTO.test(ultima.texto)) return null
    // La tarjeta puede venir antes del documento, con asteriscos o en grupos.
    let i = 2
    while (i < palabras.length - 2 && /^[\d*Xx-]+$/.test(palabras[i + 1]?.texto ?? '') && /\d{4}|\*/.test(palabras[i]?.texto ?? '')) i++
    const documento = palabras[i]
    if (!documento || !/^\d+$/.test(documento.texto)) return null
    return {
      desde: palabras[i + 1]?.x0 ?? 0,
      fila: {
        operacion,
        registrada,
        documento: documento.texto,
        descripcion: unir(palabras.slice(i + 1, -1)),
        monto: centimos(ultima.texto),
        saldo: null,
        x: ultima.x1,
      },
    }
  })

  const buscar = (patron: RegExp) => lineas.map((l) => patron.exec(textoDe(l))).find((m) => m !== null)
  const anterior = buscar(/Saldo Anterior\s*:?\s*([\d,]+\.\d{2})/i)?.[1]
  const final = buscar(/Saldo Final\s*:?\s*([\d,]+\.\d{2})/i)?.[1]
  const [, debitos, creditos] = buscar(/D[ée]bitos\s*\/\s*Cr[ée]ditos\s*:?\s*([\d,]+\.\d{2})\s+([\d,]+\.\d{2})/i) ?? []
  if (!anterior || !final || !debitos || !creditos) throw new ErrorLectura('No encontré los totales del estado de BCR.')
  const totales = { anterior: centimos(anterior), final: centimos(final), debitos: centimos(debitos), creditos: centimos(creditos) }

  // Los créditos están en la columna de la derecha. El corte correcto es el que da los totales impresos.
  const cortes = [-Infinity, ...new Set(filas.map((f) => f.x))].sort((a, b) => a - b)
  const tiposCon = (corte: number) => filas.map((f): Tipo => (f.x <= corte ? 'gasto' : 'ingreso'))
  const corte = cortes.find((c) => suma(filas, tiposCon(c), 'gasto') === totales.debitos)
  const tipos = tiposCon(corte ?? Infinity)
  if (corte === undefined) {
    const leido = filas.reduce((total, f) => total + f.monto, 0)
    throw noCuadra('BCR', `Leí ${filas.length} líneas por ${pesos(leido)}. En el estado: ${pesos(totales.debitos + totales.creditos)}.`)
  }
  revisarTotales('BCR', filas, tipos, totales)
  return terminar('BCR', filas, tipos)
}

/** Fecha sin año, número, descripción con la fecha de la operación, monto con signo y saldo. */
function leerNacional(lineas: readonly Linea[]): EstadoCuenta {
  const filas = leerFilas(lineas, (todas) => {
    // El signo puede venir suelto, en la misma línea o en la de abajo.
    const palabras = todas.filter((p) => !/^[+-]$/.test(p.texto))
    const [fecha, documento] = palabras
    const [monto, saldo] = palabras.slice(-2)
    const [, dia, mes] = /^(\d{2})[-/](\d{2})$/.exec(fecha?.texto ?? '') ?? []
    if (!dia || !documento || !/^\d+$/.test(documento.texto) || palabras.length < 5) return null
    if (!monto || !saldo || !MONTO.test(monto.texto) || !MONTO.test(saldo.texto)) return null
    const operacion = leerFecha(palabras[2]?.texto ?? '')
    return {
      desde: palabras[2]?.x0 ?? 0,
      fila: {
        operacion,
        registrada: `${mes}-${dia}`,
        documento: documento.texto,
        descripcion: unir(palabras.slice(operacion ? 3 : 2, -2)),
        monto: centimos(monto.texto),
        saldo: centimos(saldo.texto) * (/^-|-$/.test(saldo.texto) ? -1 : 1),
        x: monto.x1,
      },
    }
  })

  const M = String.raw`([\d,]+\.\d{2})`
  const patron = new RegExp(`^${M} (\\d+) ${M} (\\d+) ${M} ${M}$`)
  const totales = lineas.map((l) => patron.exec(textoDe(l))).find((m) => m !== null)
  if (!totales) throw new ErrorLectura('No encontré los totales del estado de Banco Nacional.')
  const [, anterior = '', , debitos = '', , creditos = '', final = ''] = totales
  const tipos = tiposPorSaldo('Banco Nacional', filas, centimos(anterior))
  revisarTotales('Banco Nacional', filas, tipos, {
    anterior: centimos(anterior),
    debitos: centimos(debitos),
    creditos: centimos(creditos),
    final: centimos(final),
  })
  return terminar('Banco Nacional', filas, tipos)
}

/** Fecha, código, documento, concepto con "MMDD" de la operación, débito o crédito, y saldo. */
function leerDavi(lineas: readonly Linea[]): EstadoCuenta {
  const filas = leerFilas(lineas, (palabras) => {
    const registrada = leerFecha(palabras[0]?.texto ?? '')
    const [monto, saldo] = palabras.slice(-2)
    const documento = palabras[2]
    if (!registrada || palabras.length < 6 || !/^\d+$/.test(palabras[1]?.texto ?? '')) return null
    if (!documento || !/^\d+$/.test(documento.texto)) return null
    if (!monto || !saldo || !MONTO.test(monto.texto) || !MONTO.test(saldo.texto)) return null
    const [, mes, dia] = /^(\d{2})(\d{2})$/.exec(palabras[3]?.texto ?? '') ?? []
    const traeFecha = mes !== undefined && esFecha(`2024-${mes}-${dia}`)
    return {
      // En este banco la segunda línea empieza debajo del documento.
      desde: documento.x0,
      fila: {
        operacion: traeFecha ? conAnio(`${mes}-${dia}`, registrada) : null,
        registrada,
        documento: documento.texto,
        descripcion: unir(palabras.slice(traeFecha ? 4 : 3, -2)),
        monto: centimos(monto.texto),
        saldo: centimos(saldo.texto) * (/^-|-$/.test(saldo.texto) ? -1 : 1),
        x: monto.x1,
      },
    }
  })

  const M = String.raw`([\d,]+\.\d{2})`
  const patron = new RegExp(`^${M} ${M} ${M} ${M}$`)
  const totales = lineas.map((l) => patron.exec(textoDe(l))).find((m) => m !== null)
  if (!totales) throw new ErrorLectura('No encontré los totales del estado de DaviBank.')
  const [anterior = 0, debitos = 0, creditos = 0, final = 0] = totales.slice(1).map(centimos)
  const tipos = tiposPorSaldo('DaviBank', filas, anterior)
  revisarTotales('DaviBank', filas, tipos, { anterior, debitos, creditos, final })
  return terminar('DaviBank', filas, tipos)
}

export function leerEstado(lineas: readonly Linea[]): EstadoCuenta {
  const texto = lineas.map(textoDe).join('\n')
  if (!texto.trim()) throw new ErrorLectura('El PDF no trae texto: parece una imagen escaneada.')
  if (/\b(d[óo]lares|USD)\b/i.test(texto) && !/\b(colones|CRC)\b/i.test(texto)) {
    throw new ErrorLectura('Este estado está en dólares y la app solo usa colones.')
  }
  if (/davibank/i.test(texto)) return leerDavi(lineas)
  if (/saldo diario/i.test(texto)) return leerNacional(lineas)
  if (/BCREstadosDeCuenta|D[ée]bitos\s*\/\s*Cr[ée]ditos/i.test(texto)) return leerBcr(lineas)
  throw new ErrorLectura('No reconozco este archivo. Lee estados de BCR, Banco Nacional y DaviBank.')
}
