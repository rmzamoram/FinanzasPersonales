'use client'

import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormularioCategoria } from '@/componentes/FormularioCategoria'
import { useDatos } from '@/componentes/ProveedorDatos'
import { limiteEn } from '@/lib/calculos'
import { mesDe } from '@/lib/fechas'
import { formatoColones } from '@/lib/formato'
import { guardarTema, TEMAS, type Tema } from '@/lib/tema'
import type { Categoria, Tipo } from '@/lib/tipos'

interface Edicion {
  categoria: Categoria | null
  tipo: Tipo
}

const GRUPOS: { tipo: Tipo; titulo: string }[] = [
  { tipo: 'gasto', titulo: 'Categorías de gasto' },
  { tipo: 'ingreso', titulo: 'Categorías de ingreso' },
]

export default function PaginaAjustes() {
  const { datos, hoy } = useDatos()
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const cerrar = () => setEdicion(null)

  if (edicion) return <FormularioCategoria {...edicion} alCerrar={cerrar} />

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Ajustes</h1>

      {GRUPOS.map(({ tipo, titulo }) => (
        <Lista key={tipo} titulo={titulo} alAgregar={() => setEdicion({ categoria: null, tipo })}>
          {datos.categorias
            .filter((c) => c.tipo === tipo)
            .map((c) => {
              const limite = limiteEn(datos.presupuestos, c.id, mesDe(hoy))
              return (
                <Renglon
                  key={c.id}
                  nombre={c.nombre}
                  dato={!c.activa ? 'Inactiva' : limite === null ? '' : `Límite ${formatoColones(limite)}`}
                  alTocar={() => setEdicion({ categoria: c, tipo })}
                />
              )
            })}
        </Lista>
      ))}

      <SelectorTema />
    </div>
  )
}

function Lista({ titulo, alAgregar, children }: { titulo: string; alAgregar(): void; children: React.ReactNode[] }) {
  return (
    <section aria-label={titulo}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">{titulo}</h2>
        <button
          type="button"
          aria-label={`Agregar en ${titulo.toLowerCase()}`}
          className="flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-acento"
          onClick={alAgregar}
        >
          <Plus aria-hidden size={16} />
          Agregar
        </button>
      </div>
      {children.length > 0 && <ul className="tarjeta divide-y divide-borde">{children}</ul>}
    </section>
  )
}

function Renglon({ nombre, dato, alTocar }: { nombre: string; dato: string; alTocar(): void }) {
  return (
    <li>
      <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left" onClick={alTocar}>
        <span className="min-w-0 wrap-anywhere">{nombre}</span>
        <span className="shrink-0 text-sm text-tenue tabular-nums">{dato}</span>
      </button>
    </li>
  )
}

function SelectorTema() {
  const [tema, setTema] = useState<Tema>('')
  useEffect(() => setTema((document.documentElement.dataset.tema ?? '') as Tema), [])
  return (
    <label className="block">
      <span className="mb-2 block font-semibold">Tema</span>
      <select
        className="campo"
        value={tema}
        onChange={(e) => {
          const nuevo = e.target.value as Tema
          setTema(nuevo)
          guardarTema(nuevo)
        }}
      >
        {TEMAS.map(({ valor, nombre }) => (
          <option key={valor} value={valor}>
            {nombre}
          </option>
        ))}
      </select>
    </label>
  )
}
