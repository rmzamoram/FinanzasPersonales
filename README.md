# Finanzas Personales

App web instalable para registrar ingresos y gastos en colones. Usa Next.js, Supabase y Vercel, con un solo usuario.

## Probarla sin configurar nada

Necesitás Node.js 20.9 o más nuevo (22 para correr las pruebas).

```bash
npm install
npm run dev
```

Abrí http://localhost:3000. Sin claves de Supabase, la app usa datos inventados que quedan en tu navegador, y lo avisa arriba.

## 1. Crear la base en Supabase

1. Creá un proyecto gratuito en https://supabase.com/dashboard.
2. En **Authentication**, creá tu usuario con correo y contraseña.
3. En las opciones generales de Authentication, desactivá **Allow new users to sign up**. Así nadie más puede crear una cuenta.
4. En **SQL Editor**, ejecutá los scripts de `sql/` uno por uno y en orden:

| Script | Qué hace | Control esperado |
|---|---|---|
| `01_esquema.sql` | Tablas | 4 tablas con `rls = true` |
| `02_permisos.sql` | Permisos por usuario | 12 políticas, 0 y 0 |
| `03_categorias.sql` | Categorías iniciales | gasto 12, ingreso 3 |
| `04_importacion.sql` | Importar estados de cuenta | 1, 3, true y 0 |

Si un script falla, no deja cambios a medias.

## 2. Conectar la app

1. Copiá `.env.example` como `.env.local`.
2. Completá `NEXT_PUBLIC_SUPABASE_URL` con la dirección del proyecto.
3. Completá `NEXT_PUBLIC_SUPABASE_ANON_KEY` con la clave **publishable**, que está en **Settings > API Keys**.
4. Reiniciá `npm run dev` y entrá con tu usuario.

No uses la clave `secret` ni `service_role`: estas variables llegan al navegador.

## 3. Publicar en Vercel

1. Subí esta carpeta a un repositorio de GitHub. `.env.local` queda afuera por `.gitignore`.
2. En Vercel, importá el repositorio.
3. Cargá las mismas dos variables de entorno y desplegá.
4. Abrí `https://TU-APP.vercel.app/api/health`. Tiene que responder `{"ok":true}`.

Si cambiás una variable, volvé a desplegar: Next.js las incorpora al compilar.

## 4. Instalarla en el celular

- **Android (Chrome):** menú > Instalar app.
- **iPhone (Safari):** Compartir > Agregar a inicio.

La app necesita internet para leer y guardar.

## 5. Evitar la pausa de Supabase

`.github/workflows/keep-alive.yml` consulta `/api/health` cuatro veces por día. Para activarlo, creá en GitHub la variable `APP_URL` con la dirección de tu app, en **Settings > Secrets and variables > Actions > Variables**.

Reduce el riesgo de pausa, no lo elimina. En repositorios públicos, GitHub desactiva las tareas programadas después de 60 días sin actividad.

## Importar estados de cuenta

Los movimientos entran solo por los estados de cuenta. En **Importar**, elegí los PDF de BCR, Banco Nacional o DaviBank. La app los lee en el navegador y no los sube. Si lo leído no coincide con los totales del banco, no importa ese archivo.

- Guarda la fecha, el monto, el medio de pago y la descripción, que puede traer nombres.
- No guarda los traspasos entre tus cuentas ni los pases a ahorro.
- Recuerda la categoría que elegís para cada descripción.
- No carga dos veces la misma línea, aunque la hayas anulado.

El lector es [pdf.js](https://mozilla.github.io/pdf.js/), copiado en `public/pdfjs`.

## Respaldos

El plan gratuito de Supabase no incluye respaldos automáticos. En **Historial**, elegí "Todos los meses" y descargá el CSV cada tanto. Los anulados se descargan aparte, con "Ver anulados".

## Verificar cambios

```bash
npm run typecheck
npm test
```
