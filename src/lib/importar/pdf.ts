import { ErrorLectura } from './bancos.ts'
import { armarLineas, type Linea, type Trozo } from './lineas.ts'

/** Solo lo que se usa de pdf.js. */
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string }
  getDocument(opciones: { data: Uint8Array; password?: string }): {
    promise: Promise<{
      numPages: number
      getPage(numero: number): Promise<{
        getViewport(opciones: { scale: number }): { height: number }
        getTextContent(): Promise<{
          items: { str?: string; transform?: number[]; width?: number; height?: number }[]
        }>
      }>
    }>
    destroy(): Promise<void>
  }
}

const TAMANO_MAXIMO = 10 * 1024 * 1024
// Los archivos se sirven desde public, sin pasar por el compilador. Versión: public/pdfjs/VERSION.
const RUTA: string = '/pdfjs/pdf.min.mjs'

/** El PDF pide contraseña, o la que se escribió no sirve. */
export class ErrorClave extends ErrorLectura {}

/** Lee el PDF en el navegador. El archivo no sale del dispositivo. */
export async function leerPdf(archivo: File, clave: string): Promise<Linea[]> {
  if (archivo.size > TAMANO_MAXIMO) throw new ErrorLectura('El archivo supera los 10 MB.')
  const pdfjs = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ RUTA)) as PdfJs
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs'
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()), password: clave || undefined })
  try {
    const documento = await tarea.promise
    const lineas: Linea[] = []
    for (let n = 1; n <= documento.numPages; n++) {
      const pagina = await documento.getPage(n)
      const { height } = pagina.getViewport({ scale: 1 })
      const { items } = await pagina.getTextContent()
      const trozos = items.flatMap(({ str, transform, width = 0, height: alto = 0 }): Trozo[] =>
        str && transform ? [{ texto: str, x: transform[4] ?? 0, y: height - (transform[5] ?? 0), ancho: width, alto: alto || 8 }] : [],
      )
      lineas.push(...armarLineas(n, trozos))
    }
    return lineas
  } catch (e) {
    const nombre = e instanceof Error ? e.name : ''
    if (nombre === 'PasswordException') {
      throw new ErrorClave(clave ? 'La contraseña no abre este archivo.' : 'Este archivo tiene contraseña. Escribila arriba.')
    }
    if (nombre === 'InvalidPDFException') throw new ErrorLectura('El archivo no es un PDF válido.')
    throw e
  } finally {
    await tarea.destroy()
  }
}
