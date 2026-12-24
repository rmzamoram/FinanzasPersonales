/** Una palabra del PDF con su posición. La y crece hacia abajo. */
export interface Palabra {
  texto: string
  x0: number
  x1: number
}

export interface Linea {
  pagina: number
  y: number
  alto: number
  palabras: Palabra[]
}

/** Un trozo de texto como lo entrega el PDF: puede traer varias palabras o media palabra. */
export interface Trozo {
  texto: string
  x: number
  y: number
  ancho: number
  alto: number
}

/** Junta los trozos que están a la misma altura y los separa en palabras. */
export function armarLineas(pagina: number, trozos: readonly Trozo[]): Linea[] {
  const filas: { y: number; alto: number; trozos: Trozo[] }[] = []
  for (const trozo of [...trozos].sort((a, b) => a.y - b.y)) {
    if (!trozo.texto.trim()) continue
    const fila = filas.at(-1)
    if (fila && trozo.y - fila.y <= Math.min(fila.alto, trozo.alto) * 0.4) fila.trozos.push(trozo)
    else filas.push({ y: trozo.y, alto: trozo.alto, trozos: [trozo] })
  }

  return filas.map(({ y, alto, trozos: partes }) => {
    const palabras: Palabra[] = []
    let fin = -Infinity
    let pegar = false
    for (const { texto, x, ancho } of partes.sort((a, b) => a.x - b.x)) {
      const porLetra = ancho / texto.length
      // Un trozo pegado al anterior continúa la misma palabra.
      pegar = x - fin < alto * 0.15
      for (const hallada of texto.matchAll(/\S+/g)) {
        const x0 = x + hallada.index * porLetra
        const x1 = x0 + hallada[0].length * porLetra
        const anterior = palabras.at(-1)
        if (pegar && hallada.index === 0 && anterior && x - anterior.x1 < alto * 0.15) {
          anterior.texto += hallada[0]
          anterior.x1 = x1
        } else palabras.push({ texto: hallada[0], x0, x1 })
      }
      fin = x + ancho
    }
    return { pagina, y, alto, palabras }
  })
}

export const textoDe = (linea: Linea) => linea.palabras.map((p) => p.texto).join(' ')
