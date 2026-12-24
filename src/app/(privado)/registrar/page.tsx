import { redirect } from 'next/navigation'

/** Dirección anterior del registro manual: los movimientos entran solo por los estados de cuenta. */
export default function PaginaRegistrar() {
  redirect('/importar')
}
