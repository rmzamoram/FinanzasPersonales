import type { ReactNode } from 'react'
import { Encabezado } from '@/componentes/Encabezado'
import { Navegacion } from '@/componentes/Navegacion'
import { ProveedorDatos } from '@/componentes/ProveedorDatos'

export default function LayoutPrivado({ children }: { children: ReactNode }) {
  return (
    <ProveedorDatos>
      <Encabezado />
      <main className="mx-auto max-w-xl px-4 pt-4 pb-28">{children}</main>
      <Navegacion />
    </ProveedorDatos>
  )
}
