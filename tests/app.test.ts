import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { compararMeses, limiteEn, resumirMes, sumar, totalesDe } from '../src/lib/calculos.ts'
import { CATEGORIAS, crearRepositorioEjemplo, datosIniciales } from '../src/lib/datos/ejemplo.ts'
import { diaDelMes, esFecha, hoyEnCostaRica, sumarMeses } from '../src/lib/fechas.ts'
import { formatoColones, leerMonto, montoEditable } from '../src/lib/formato.ts'
import { aCsv, filtrar, SIN_FILTROS } from '../src/lib/historial.ts'
import { MEDIOS_PAGO, type Datos, type DatosMovimiento, type Movimiento } from '../src/lib/tipos.ts'
import { validarCategoria, validarMovimiento } from '../src/lib/validacion.ts'

const mov = (cambios: Partial<Movimiento> = {}): Movimiento => ({
  id: 'x',
  tipo: 'gasto',
  categoria_id: 'gasto-1',
  monto: 1000,
  fecha: '2026-12-10',
  detalle: null,
  medio_pago: null,
  anulado_en: null,
  ...cambios,
})
const con = (movimientos: Movimiento[], otros: Partial<Datos> = {}): Datos => ({
  categorias: CATEGORIAS,
  movimientos,
  presupuestos: [],
  ...otros,
})

describe('fechas', () => {
  it('cambia de día a medianoche de Costa Rica, no a la de UTC', () => {
    assert.equal(hoyEnCostaRica(new Date('2027-01-01T05:59:00Z')), '2026-12-31')
    assert.equal(hoyEnCostaRica(new Date('2027-01-01T06:00:00Z')), '2027-01-01')
  })
  it('suma meses cruzando el año', () => {
    assert.equal(sumarMeses('2026-12', 1), '2027-01')
    assert.equal(sumarMeses('2027-01', -1), '2026-12')
    assert.equal(sumarMeses('2026-03', -15), '2024-12')
  })
  it('usa el último día en meses cortos', () => {
    assert.equal(diaDelMes('2027-02', 31), '2027-02-28')
    assert.equal(diaDelMes('2028-02', 31), '2028-02-29')
  })
  it('rechaza fechas que no existen', () => {
    assert.ok(esFecha('2028-02-29'))
    for (const f of ['2026-02-30', '2026-13-01', '2026-00-10', '26-01-01', '', '1999-12-31']) assert.ok(!esFecha(f), f)
  })
})

describe('montos', () => {
  it('distingue miles de céntimos', () => {
    const casos: [string, number | null][] = [
      ['12450', 12450], ['12.450', 12450], ['12,450', 12450], ['12 450', 12450], ['₡12 450', 12450],
      ['1.234.567,89', 1234567.89], ['1,234,567.8', 1234567.8], ['12,45', 12.45], ['12450.5', 12450.5],
      ['1.234.56', null], ['1234.567', null], ['1.23.456', null], ['-5', null], ['', null], ['abc', null], ['1e5', null],
    ]
    for (const [texto, esperado] of casos) assert.equal(leerMonto(texto), esperado, texto)
  })
  it('un monto en edición se vuelve a leer igual', () => {
    for (const n of [1500.5, 0.05, 42350.55, 999999999]) assert.equal(leerMonto(montoEditable(n)), n)
  })
  it('suma sin errores de decimales', () => assert.equal(sumar([0.1, 0.2]), 0.3))
  it('muestra céntimos solo si los hay', () => {
    assert.match(formatoColones(-1500), /^−₡1\s500$/)
    assert.match(formatoColones(1500.5), /^₡1\s500,50$/)
  })
})

describe('cálculos', () => {
  it('excluye anulados y permite pasar de 100 %', () => {
    const t = totalesDe([
      mov({ tipo: 'ingreso', categoria_id: 'ingreso-1', monto: 1000 }),
      mov({ monto: 1500 }),
      mov({ monto: 9999, anulado_en: '2026-12-11T00:00:00Z' }),
    ])
    assert.deepEqual(t, { ingresos: 1000, gastos: 1500, balance: -500, porcentaje: 150 })
  })
  it('sin ingresos no inventa un porcentaje', () => assert.equal(totalesDe([mov()]).porcentaje, null))
  it('separa los meses, también entre años', () => {
    const datos = con([mov({ fecha: '2026-12-31', monto: 10 }), mov({ fecha: '2027-01-01', monto: 20 })])
    assert.equal(resumirMes(datos, '2026-12').gastos, 10)
    assert.equal(resumirMes(datos, '2027-01').gastos, 20)
    assert.deepEqual(compararMeses(datos, '2027-01', 2).map((m) => [m.mes, m.gastos]), [['2026-12', 10], ['2027-01', 20]])
  })
  it('un límite nuevo no cambia los meses anteriores y se puede quitar', () => {
    const p = [
      { categoria_id: 'gasto-1', desde_mes: '2026-10-01', limite: 100 },
      { categoria_id: 'gasto-1', desde_mes: '2026-12-01', limite: 200 },
      { categoria_id: 'gasto-1', desde_mes: '2027-02-01', limite: null },
    ]
    const limites = ['2026-09', '2026-11', '2026-12', '2027-01', '2027-02'].map((m) => limiteEn(p, 'gasto-1', m))
    assert.deepEqual(limites, [null, 100, 200, 200, null])
  })
})

describe('historial', () => {
  it('busca sin tildes y separa los anulados', () => {
    const datos = con([
      mov({ id: 'a', detalle: 'Café' }),
      mov({ id: 'b', detalle: 'Café', anulado_en: '2026-12-11T00:00:00Z' }),
      mov({ id: 'c', detalle: 'Pan' }),
    ])
    assert.deepEqual(filtrar(datos, { ...SIN_FILTROS, texto: 'cafe' }).map((m) => m.id), ['a'])
    assert.deepEqual(filtrar(datos, { ...SIN_FILTROS, verAnulados: true }).map((m) => m.id), ['b'])
  })
  it('exporta un CSV seguro para Excel', () => {
    const csv = aCsv([mov({ monto: 1500.5, detalle: '=1+1; "x"' })], con([]))
    assert.ok(csv.startsWith('\uFEFFFecha;'))
    assert.ok(csv.includes(`2026-12-10;Gasto;Vivienda;1500,50;"'=1+1; ""x""";;Vigente`))
  })
})

describe('validación', () => {
  const campos = { tipo: 'gasto', monto: '1.500', fecha: '2026-12-10', categoriaId: 'gasto-1', detalle: ' ', medioPago: '' } as const
  it('acepta un movimiento completo', () => {
    const r = validarMovimiento(campos, CATEGORIAS)
    assert.ok('movimiento' in r && r.movimiento.monto === 1500 && r.movimiento.detalle === null)
  })
  it('informa todos los errores juntos', () => {
    const r = validarMovimiento({ ...campos, monto: '0', fecha: '', categoriaId: 'ingreso-1' }, CATEGORIAS)
    assert.ok('errores' in r)
    assert.deepEqual(Object.keys(r.errores).sort(), ['categoria', 'fecha', 'monto'])
  })
  it('no repite nombres de categoría', () => {
    assert.ok(validarCategoria({ id: 'n', nombre: ' educacion ', tipo: 'gasto' }, CATEGORIAS))
    assert.equal(validarCategoria({ id: 'gasto-1', nombre: 'Vivienda', tipo: 'gasto' }, CATEGORIAS), null)
  })
})

describe('modo de ejemplo', () => {
  const datosDe = ({ anulado_en: _, ...datos }: Movimiento): DatosMovimiento => datos
  const crear = () => {
    const guardado = new Map<string, string>()
    return crearRepositorioEjemplo(() => ({
      getItem: (k) => guardado.get(k) ?? null,
      setItem: (k, v) => void guardado.set(k, v),
      removeItem: (k) => void guardado.delete(k),
    }))
  }
  it('editar conserva los demás datos, y anular se puede deshacer', async () => {
    const repo = crear()
    const buscar = async (id: string) => (await repo.leerDatos()).movimientos.find((m) => m.id === id)
    const importado = { ...datosDe(mov({ id: 'n1' })), referencia: 'BCR|1' }
    await repo.importar([importado], [])
    await repo.editarMovimiento(datosDe(mov({ id: 'n1', monto: 2500 })))
    await repo.anularMovimiento('n1', true)
    assert.ok((await buscar('n1'))?.anulado_en)
    await repo.anularMovimiento('n1', false)
    assert.deepEqual(await buscar('n1'), { ...importado, monto: 2500, anulado_en: null })
    await assert.rejects(repo.editarMovimiento(datosDe(mov({ id: 'otro' }))), /no existe/)
  })
  it('no crea movimientos futuros en los datos iniciales', () => {
    const { movimientos } = datosIniciales('2027-01-01')
    assert.ok(movimientos.length > 0 && movimientos.every((m) => m.fecha <= '2027-01-01'))
  })
})

describe('coincidencia con los scripts SQL', () => {
  const sql = (nombre: string) => readFileSync(new URL(`../sql/${nombre}`, import.meta.url), 'utf8')
  it('las categorías y los medios de pago son los mismos', () => {
    const filas = [...sql('03_categorias.sql').matchAll(/\(v_user_id, '(.+?)', '(\w+)', (\d+)\)/g)]
    assert.deepEqual(
      filas.map(([, nombre, tipo, orden]) => [nombre, tipo, Number(orden)]),
      CATEGORIAS.map((c) => [c.nombre, c.tipo, c.orden]),
    )
    assert.ok(sql('01_esquema.sql').includes(`(${MEDIOS_PAGO.map((m) => `'${m}'`).join(', ')})`))
  })
})
