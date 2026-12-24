import { mesDe } from './fechas.ts'
import type { Datos, Mes, Movimiento } from './tipos.ts'

export interface Filtros {
  texto: string
  mes: Mes | ''
  tipo: string
  categoriaId: string
  verAnulados: boolean
}
export const SIN_FILTROS: Filtros = { texto: '', mes: '', tipo: '', categoriaId: '', verAnulados: false }

/** Sin tildes ni mayúsculas, para que "cafe" encuentre "Café". */
export const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** Del más nuevo al más viejo. Muestra los vigentes o los anulados, nunca mezclados. */
export function filtrar({ movimientos, categorias }: Datos, filtros: Filtros): Movimiento[] {
  const nombres = new Map(categorias.map((c) => [c.id, c.nombre]))
  const buscado = normalizar(filtros.texto)
  return movimientos
    .filter(
      (m) =>
        (m.anulado_en !== null) === filtros.verAnulados &&
        (!filtros.mes || mesDe(m.fecha) === filtros.mes) &&
        (!filtros.tipo || m.tipo === filtros.tipo) &&
        (!filtros.categoriaId || m.categoria_id === filtros.categoriaId) &&
        normalizar(`${m.detalle ?? ''} ${nombres.get(m.categoria_id) ?? ''} ${m.medio_pago ?? ''}`).includes(buscado),
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
}

export const mesesCon = (movimientos: readonly Movimiento[]): Mes[] =>
  [...new Set(movimientos.map((m) => mesDe(m.fecha)))].sort().reverse()

function celda(texto: string): string {
  // Excel ejecuta como fórmula un texto que empieza con estos signos: el apóstrofo lo evita.
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto
  return /[";\n\r]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro
}

/** CSV con punto y coma y coma decimal, como lo espera Excel en español. */
export function aCsv(movimientos: readonly Movimiento[], { categorias }: Datos): string {
  const nombres = new Map(categorias.map((c) => [c.id, c.nombre]))
  const filas = movimientos.map((m) =>
    [
      m.fecha,
      m.tipo === 'ingreso' ? 'Ingreso' : 'Gasto',
      celda(nombres.get(m.categoria_id) ?? ''),
      m.monto.toFixed(2).replace('.', ','),
      celda(m.detalle ?? ''),
      m.medio_pago ?? '',
      m.anulado_en ? 'Anulado' : 'Vigente',
    ].join(';'),
  )
  // La marca inicial hace que Excel lea bien las tildes.
  return `\uFEFF${['Fecha;Tipo;Categoría;Monto;Detalle;Medio de pago;Estado', ...filas].join('\r\n')}\r\n`
}
