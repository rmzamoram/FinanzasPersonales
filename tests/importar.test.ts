import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { CATEGORIAS, crearRepositorioEjemplo } from '../src/lib/datos/ejemplo.ts'
import { conAnio, leerEstado, type EstadoCuenta } from '../src/lib/importar/bancos.ts'
import { armarLineas, textoDe, type Linea } from '../src/lib/importar/lineas.ts'
import { elegir, movimientosDe, NO_IMPORTAR, POR_DECIDIR, prepararRevision, reglasDe, TRASPASO } from '../src/lib/importar/revision.ts'
import { categoriaPorPalabras, claveDe, conceptoDe, medioDe, mismaPersona } from '../src/lib/importar/sugerencias.ts'
import type { Datos, Movimiento } from '../src/lib/tipos.ts'

// Todos los datos son inventados. Solo se conserva el formato de cada banco.
const LETRA = 5

/** Convierte un dibujo de texto en líneas con posiciones: cada carácter mide 5 y cada renglón baja 12. */
const pagina = (texto: string, numero = 1): Linea[] =>
  texto.split('\n').flatMap((renglon, i) =>
    armarLineas(
      numero,
      [...renglon.matchAll(/\S+/g)].map((p) => ({
        texto: p[0],
        x: p.index * LETRA,
        y: i * 12,
        ancho: p[0].length * LETRA,
        alto: 9,
      })),
    ),
  )

const BCR = `
                     Período de Corte 02/11/2026 al 30/11/2026
                                          Saldo Anterior :                       1,000.00
  Movimiento  Contable  Documento  Concepto                       Monto Débito     Monto Crédito
  31/10/26    02/11/26  11111111   SINPE MOVIL OTRA ENT - Transferencia SINPE    200.50
  03/11/26    03/11/26  22222222   INTERNET DTR SINPE - PEREZ SOTO ANAentidad-1                 50,000.00
  05/11/26    05/11/26   3333333   ND AH AYA BANCOBCR - AYA  123456            9,000.00
  Pág. 1 de 1
                              Débitos / Créditos:            9,200.50          50,000.00
                              Saldo Final :                                     41,799.50`

const NACIONAL = `
  FECHA   NÚMERO     DESCRIPCIÓN                                    MONTO        SALDO DIARIO
  29-12   901        28-12-26 PEREZ SOTO ANA                     50,000.00-        50,000.00
                     MA/TRANSFERENCIAOTRAENT
  31-12   902        30-12-26 DLC UBER RIDES SAN JOSE CR          1,000.25-        48,999.75
  02-01   903        EMPRESA INVENTADA SA/ANA PEREZ             300,000.00        348,999.75
                                                                          +
  02-01   904        31-12-26 TIENDA SAN JOSE CR                    500.00-       348,499.75
  Saldo Anterior        Débitos          Créditos       Saldo Actual
  100,000.00   3   51,500.25   1   300,000.00   348,499.75`

const DAVI = `
  DAVIBANK (COSTA RICA) S.A.
  Fecha       Ag.Mov  Doc/Ref    Concepto                      Débitos     Créditos      Saldo
  02/01/2027  114     500000001  1231 HELADERIA MALL            350.00                  9,650.00
                      SAN PE
  03/01/2027  296     500000002  SOLICITUD DE FONDOS                       10,500.00   20,150.00
  Saldo Inicial   (1) Débitos  (1) Créditos  Saldo Actual
  10,000.00       350.00       10,500.00     20,150.00`

const datos = (movimientos: Movimiento[] = []): Datos => ({ categorias: CATEGORIAS, movimientos, presupuestos: [] })
const NADA = { importados: [], reglas: [] }
const idDe = (nombre: string) => CATEGORIAS.find((c) => c.nombre === nombre)?.id ?? ''

describe('líneas del PDF', () => {
  it('une trozos pegados, separa palabras y tolera alturas apenas distintas', () => {
    const t = (texto: string, x: number, y: number) => ({ texto, x, y, ancho: texto.length * 5, alto: 9 })
    const lineas = armarLineas(1, [t('150.', 60, 11), t('00-', 80, 10), t('PAGO  DE', 0, 10), t('OTRA', 0, 24)])
    assert.deepEqual(lineas.map(textoDe), ['PAGO DE 150.00-', 'OTRA'])
  })
})

describe('lectura por banco', () => {
  it('BCR: separa débitos y créditos por columna', () => {
    const { banco, movimientos } = leerEstado(pagina(BCR))
    assert.equal(banco, 'BCR')
    assert.deepEqual(
      movimientos.map((m) => [m.fecha, m.tipo, m.monto]),
      [['2026-10-31', 'gasto', 200.5], ['2026-11-03', 'ingreso', 50000], ['2026-11-05', 'gasto', 9000]],
    )
    assert.equal(movimientos[0]?.referencia, 'BCR|2026-11-02|11111111|gasto|200.50')
  })
  it('BCR: lee la línea aunque traiga número de tarjeta', () => {
    const { movimientos } = leerEstado(pagina(BCR.replace('02/11/26  11111111 ', '02/11/26 4000********1234 11111111 ')))
    assert.ok(movimientos[0]?.referencia.includes('|11111111|'))
  })
  it('Banco Nacional: completa el año, une dos líneas y no depende del signo', () => {
    const { movimientos } = leerEstado(pagina(NACIONAL))
    assert.deepEqual(
      movimientos.map((m) => [m.fecha, m.tipo, m.monto, m.descripcion]),
      [
        ['2026-12-28', 'gasto', 50000, 'PEREZ SOTO ANA MA/TRANSFERENCIAOTRAENT'],
        ['2026-12-30', 'gasto', 1000.25, 'DLC UBER RIDES SAN JOSE CR'],
        ['2027-01-02', 'ingreso', 300000, 'EMPRESA INVENTADA SA/ANA PEREZ'],
        ['2026-12-31', 'gasto', 500, 'TIENDA SAN JOSE CR'],
      ],
    )
  })
  it('DaviBank: usa la fecha de la compra, también al cruzar el año', () => {
    const { movimientos } = leerEstado(pagina(DAVI))
    assert.deepEqual(
      movimientos.map((m) => [m.fecha, m.tipo, m.monto, m.descripcion]),
      [['2026-12-31', 'gasto', 350, 'HELADERIA MALL SAN PE'], ['2027-01-03', 'ingreso', 10500, 'SOLICITUD DE FONDOS']],
    )
  })
  it('no importa nada si falta una línea o cambia un monto', () => {
    for (const [texto, linea] of [[BCR, '3333333'], [NACIONAL, 'UBER'], [DAVI, 'SOLICITUD']] as const) {
      const sin = texto.split('\n').filter((l) => !l.includes(linea)).join('\n')
      assert.throws(() => leerEstado(pagina(sin)), /no cuadra/, linea)
    }
    assert.throws(() => leerEstado(pagina(BCR.replace('200.50', '201.50'))), /no cuadra/)
  })
  it('rechaza dólares, imágenes y archivos desconocidos', () => {
    assert.throws(() => leerEstado(pagina(`Cuenta en DOLARES\n${BCR}`)), /dólares/)
    assert.throws(() => leerEstado([]), /imagen/)
    assert.throws(() => leerEstado(pagina('Factura 123')), /No reconozco/)
  })
  it('dos líneas idénticas en un archivo tienen referencias distintas', () => {
    const linea = '  03/01/2027  114  7  0102 PEAJE  100.00   900.00'
    const texto = `DAVIBANK\n${linea}\n${linea.replace('900.00', '800.00')}\n  1,000.00 200.00 0.00 800.00`
    const referencias = leerEstado(pagina(texto)).movimientos.map((m) => m.referencia)
    assert.equal(new Set(referencias).size, 2)
  })
  it('elige el año más cercano', () => {
    assert.equal(conAnio('12-31', '2027-01-02'), '2026-12-31')
    assert.equal(conAnio('01-02', '2026-12-31'), '2027-01-02')
  })
})

describe('sugerencias', () => {
  it('quita el canal del banco y no recuerda lo genérico', () => {
    assert.equal(conceptoDe('SINPE MOVIL OTRA ENT - Pago alquiler**'), 'Pago alquiler')
    assert.equal(claveDe('SINPE MOVIL OTRA ENT - 0-Ana-88880000-0'), 'ana')
    for (const d of ['MONEDERO SINPE MOVIL - Transferencia SINPE', 'SOLICITUD DE FONDOS', 'DTR TIEMPOREAL SINPE - Transferenciaotraentidad', 'SINPE MOVIL OTRA ENT - 0-____-0']) {
      assert.equal(claveDe(d), null, d)
    }
  })
  it('distingue comida de transporte en la misma marca', () => {
    const nombre = (d: string) => CATEGORIAS.find((c) => c.id === categoriaPorPalabras(d, 'gasto', CATEGORIAS))?.nombre
    assert.equal(nombre('DLC UBER EATS SAN JOSE'), 'Comidas fuera')
    assert.equal(nombre('DLC UBER RIDES SAN JOSE'), 'Transporte')
    assert.equal(nombre('TIENDA CUALQUIERA'), undefined)
    // Sin la categoría de comida no se sugiere transporte: queda por decidir.
    const sinComida = CATEGORIAS.filter((c) => c.nombre !== 'Comidas fuera')
    assert.equal(categoriaPorPalabras('DLC UBER EATS SAN JOSE', 'gasto', sinComida), null)
  })
  it('cuenta los retiros de cajero como gasto, en "Efectivo" si existe', () => {
    const retiro = 'BNCR/CAJ AUT MALL INVENTADO'
    assert.equal(categoriaPorPalabras(retiro, 'gasto', CATEGORIAS), idDe('Otros gastos'))
    const efectivo = { id: 'e', nombre: 'Efectivo', tipo: 'gasto', orden: 13, activa: true } as const
    assert.equal(categoriaPorPalabras(retiro, 'gasto', [...CATEGORIAS, efectivo]), 'e')
    assert.equal(medioDe(retiro, 'gasto'), 'Efectivo')
  })
  it('reconoce el alquiler pagado por SINPE, aunque venga cortado o con asteriscos', () => {
    for (const texto of ['Pago alquiler**', 'PAGO ALQUILER', 'Pago alqui****']) {
      const descripcion = `SINPE MOVIL OTRA ENT - ${texto}`
      assert.equal(categoriaPorPalabras(descripcion, 'gasto', CATEGORIAS), idDe('Vivienda'), texto)
    }
    const alquiler = { id: 'a', nombre: 'Alquiler', tipo: 'gasto', orden: 13, activa: true } as const
    assert.equal(categoriaPorPalabras('SINPE MOVIL OTRA ENT - Pago alquiler', 'gasto', [...CATEGORIAS, alquiler]), 'a')
  })
  it('reconoce el medio de pago', () => {
    assert.equal(medioDe('SINPE MOVIL OTRA ENT - x', 'gasto'), 'SINPE Móvil')
    assert.equal(medioDe('SINPE-TP COSTA RICA', 'gasto'), 'Tarjeta de débito')
    assert.equal(medioDe('INTERNET DTR SINPE - x', 'ingreso'), 'Transferencia')
    assert.equal(medioDe('EMPRESA SA', 'ingreso'), null)
  })
  it('reconoce un nombre cortado, sin mezclar familiares', () => {
    assert.ok(mismaPersona('perez soto ana ma', 'perez soto ana maria'))
    assert.ok(!mismaPersona('perez soto ana ma', 'perez soto luis'))
  })
})

describe('revisión', () => {
  const m = (descripcion: string, tipo: 'gasto' | 'ingreso', monto: number, fecha = '2026-11-14') => ({
    descripcion, tipo, monto, fecha, referencia: `${descripcion}|${tipo}|${monto}|${fecha}`,
  })
  const estados: EstadoCuenta[] = [
    { banco: 'Banco Nacional', movimientos: [
      m('PEREZ SOTO ANA MA/TRANSFERENCIAOTRAENT', 'gasto', 150000),
      m('PEREZ SOTO ANA MA/TRANSFERENCIAOTRAENT', 'gasto', 9000, '2026-12-09'),
      m('EMPRESA INVENTADA SA/ANA', 'ingreso', 300000),
      m('EMPRESA INVENTADA SA/ANA', 'ingreso', 310000, '2026-11-29'),
      m('FONDO DE INV X/INVERSION EN FONDO', 'gasto', 40000),
      m('FARMACIA UNO', 'gasto', 5000),
    ] },
    { banco: 'BCR', movimientos: [
      m('INTERNET DTR SINPE - PEREZ SOTO ANAentidad', 'ingreso', 150000, '2026-11-15'),
      m('SINPE MOVIL OTRA ENT - Transferencia SINPE', 'gasto', 7000),
    ] },
  ]
  const grupos = (filas: ReturnType<typeof prepararRevision>['filas']) =>
    Object.fromEntries(['decidir', 'listos', 'traspasos', 'repetidos'].map((g) => [g, filas.filter((f) => f.grupo === g).length]))

  it('empareja traspasos y aplica el nombre propio a los que quedaron sin pareja', () => {
    assert.deepEqual(grupos(prepararRevision(estados, datos(), NADA).filas), { decidir: 3, listos: 1, traspasos: 4, repetidos: 0 })
  })
  it('un traspaso nunca se guarda como movimiento, y su nombre se recuerda', () => {
    const { filas } = prepararRevision(estados, datos(), NADA)
    assert.deepEqual(movimientosDe(filas).map((x) => x.detalle), ['FARMACIA UNO'])
    const reglas = reglasDe(filas)
    assert.ok(reglas.length > 0 && reglas.every((r) => r.categoria_id === null))
    const solo = prepararRevision([estados[1] as EstadoCuenta], datos(), { importados: [], reglas })
    assert.equal(grupos(solo.filas).traspasos, 1)
  })
  it('los pases enviados desde BCR son traspasos, aunque se importe solo ese banco', () => {
    const bcr: EstadoCuenta = { banco: 'BCR', movimientos: [
      m('DTR TIEMPOREAL SINPE - Transferenciaotraentidad', 'gasto', 5000),
      m('DTR TIEMPOREAL SINPE - Solicitud de fondos', 'gasto', 6000),
      m('DTR TIEMPOREAL SINPE - Transferenciaotraentidad', 'ingreso', 7000),
    ] }
    const { filas } = prepararRevision([bcr], datos(), NADA)
    assert.deepEqual(filas.map((f) => [f.grupo, f.eleccion]), [['traspasos', TRASPASO], ['traspasos', TRASPASO], ['decidir', POR_DECIDIR]])
    assert.deepEqual(movimientosDe(elegir(filas, filas[0]?.id ?? '', idDe('Otros gastos'))).map((x) => x.monto), [5000])
  })
  it('un SINPE devuelto por depósito no cuenta, y el nombre de quien devolvió no se toma por propio', () => {
    const bcr: EstadoCuenta = { banco: 'BCR', movimientos: [m('SINPE MOVIL OTRA ENT - Transferencia SINPE', 'gasto', 8000)] }
    const nacional: EstadoCuenta = { banco: 'Banco Nacional', movimientos: [
      m('ROJAS MORA LUIS/TRANSFERENCIA', 'ingreso', 8000, '2026-11-15'),
      m('ROJAS MORA LUIS/TRANSFERENCIA', 'ingreso', 25000, '2026-11-20'),
    ] }
    const { filas } = prepararRevision([bcr, nacional], datos(), NADA)
    assert.deepEqual(filas.map((f) => f.eleccion), [TRASPASO, TRASPASO, POR_DECIDIR])
    assert.deepEqual(reglasDe(filas), [])
  })
  it('una elección se aplica a las parecidas y se recuerda', () => {
    let { filas } = prepararRevision(estados, datos(), NADA)
    const salarios = filas.filter((f) => f.clave?.startsWith('empresa'))
    filas = elegir(filas, salarios[0]?.id ?? '', idDe('Salario'))
    assert.equal(filas.filter((f) => f.eleccion === idDe('Salario')).length, 2)
    const luego = prepararRevision(estados, datos(), { importados: [], reglas: reglasDe(filas) })
    assert.equal(luego.filas.filter((f) => f.eleccion === idDe('Salario')).length, 2)
  })
  it('guarda lo escrito junto con la descripción del banco y distingue los retiros', () => {
    const estado: EstadoCuenta = { banco: 'BCR', movimientos: [
      m('SINPE MOVIL OTRA ENT - Transferencia SINPE', 'gasto', 7000),
      m('BNCR/CAJ AUT MALL INVENTADO', 'gasto', 20000),
      m('SINPE MOVIL OTRA ENT - 0-Ana-88880000-0', 'gasto', 3000),
    ] }
    const { filas } = prepararRevision([estado], datos(), NADA)
    const listas = filas.map((f) => ({ ...f, eleccion: idDe('Otros gastos'), nota: f.clave === null ? ' Favor a Luis ' : '' }))
    assert.deepEqual(movimientosDe(listas).map((x) => [x.detalle, x.medio_pago]), [
      ['Favor a Luis · SINPE MOVIL OTRA ENT - Transferencia SINPE', 'SINPE Móvil'],
      ['Retiro de cajero · CAJ AUT MALL INVENTADO', 'Efectivo'],
      ['Ana-88880000', 'SINPE Móvil'],
    ])
  })
  it('no aplica a las demás una descripción genérica ni "No importar"', () => {
    const { filas } = prepararRevision(estados, datos(), NADA)
    const salario = filas.find((f) => f.clave?.startsWith('empresa'))
    assert.equal(elegir(filas, salario?.id ?? '', NO_IMPORTAR).filter((f) => f.eleccion === NO_IMPORTAR).length, 1)
    const generica = filas.find((f) => f.clave === null)
    assert.deepEqual(reglasDe(elegir(filas, generica?.id ?? '', TRASPASO)).filter((r) => !r.clave.startsWith('perez')), [])
  })
  it('avisa si parece cargado a mano, una sola vez por movimiento', () => {
    const manual = { ...m('', 'gasto', 5000, '2026-11-13'), id: 'a', categoria_id: 'gasto-6', detalle: null, medio_pago: null, anulado_en: null }
    const dos: EstadoCuenta[] = [{ banco: 'BCR', movimientos: [m('FARMACIA UNO', 'gasto', 5000), m('FARMACIA DOS', 'gasto', 5000)] }]
    const { filas } = prepararRevision(dos, datos([manual]), NADA)
    assert.deepEqual(grupos(filas), { decidir: 0, listos: 1, traspasos: 0, repetidos: 1 })
  })
  it('importar dos veces no duplica, aunque se haya anulado', async () => {
    const guardado = new Map<string, string>()
    const repo = crearRepositorioEjemplo(() => ({
      getItem: (k) => guardado.get(k) ?? null,
      setItem: (k, v) => void guardado.set(k, v),
      removeItem: (k) => void guardado.delete(k),
    }))
    const { filas } = prepararRevision(estados, datos(), NADA)
    const nuevos = movimientosDe(filas)
    const antes = (await repo.leerDatos()).movimientos.length
    await repo.importar(nuevos, reglasDe(filas))
    await repo.anularMovimiento(nuevos[0]?.id ?? '', true)
    await repo.importar(nuevos, [])
    assert.equal((await repo.leerDatos()).movimientos.length, antes + 1)
    const otra = prepararRevision(estados, await repo.leerDatos(), await repo.leerImportacion())
    assert.equal(otra.yaRegistrados, 1)
  })
})

describe('pdf.js', () => {
  it('los dos archivos son de la versión declarada', () => {
    const leer = (n: string) => readFileSync(new URL(`../public/pdfjs/${n}`, import.meta.url), 'utf8')
    const version = leer('VERSION').trim()
    for (const archivo of ['pdf.min.mjs', 'pdf.worker.min.mjs']) assert.ok(leer(archivo).includes(version), archivo)
  })
})
