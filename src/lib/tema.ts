export const CLAVE_TEMA = 'finanzas-tema'
export const TEMAS = [
  { valor: '', nombre: 'Automático' },
  { valor: 'claro', nombre: 'Claro' },
  { valor: 'oscuro', nombre: 'Oscuro' },
] as const
export type Tema = (typeof TEMAS)[number]['valor']

export function guardarTema(tema: Tema) {
  if (tema) document.documentElement.dataset.tema = tema
  else delete document.documentElement.dataset.tema
  try {
    if (tema) localStorage.setItem(CLAVE_TEMA, tema)
    else localStorage.removeItem(CLAVE_TEMA)
  } catch {
    // Sin almacenamiento, el tema dura hasta cerrar la app.
  }
}

/** Corre antes de pintar, para que la pantalla no cambie de color al abrir. */
export const SCRIPT_TEMA = `try{var t=localStorage.getItem('${CLAVE_TEMA}');if(t==='claro'||t==='oscuro')document.documentElement.dataset.tema=t}catch(e){}`
