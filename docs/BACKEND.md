# Servidor en línea (Supabase)

Con el servidor conectado, **cada cliente usa la app en su propio teléfono**: la solicitud de inscripción
llega a tu panel, tú confirmas el pago y le das un código de activación, y a partir de ahí el cliente ve sus
rutinas, reservas y mensajes, que se sincronizan con tu teléfono en tiempo real.

Sin servidor, la app funciona igual que antes (modo local): todo queda en el teléfono donde se usa. La app
elige el modo al compilarse: si tiene las dos variables `EXPO_PUBLIC_SUPABASE_*`, usa el servidor.

## Qué hace el servidor

Todas las reglas del negocio se aplican **en el servidor**, no en el teléfono, así que un cliente no puede
saltárselas aunque modifique la app:

- **Un solo administrador.** La primera cuenta se crea con un código de instalación de un solo uso.
- **Nadie se registra libremente.** Las cuentas de cliente solo se crean con un código de activación que tú
  generas al confirmar una inscripción pagada (vence en 14 días y está ligado al correo del cliente).
- **₡2.000 de inscripción.** Una inscripción solo pasa a *pagada* cuando registras y **confirmas** un pago
  que cubre el importe. Un cliente no puede marcarla como pagada.
- **Máximo 6 plazas** por grupo reducido (1 en sesión personal), también con reservas simultáneas.
- **Cada cliente ve solo sus datos** (políticas de acceso por fila, RLS). De las sesiones grupales ve
  cuántas plazas quedan, nunca quién reservó.
- **Restablecer contraseña** con un código que generas tú (24 h, 5 intentos), sin depender del correo.
- **Eliminar cuenta**: borra al cliente y sus datos; los pagos se conservan sin nombre ni contacto.

Todo está en cinco migraciones, en `supabase/migrations/`: la principal, la del enlace de pago con tarjeta, la de la música, la del ranking mensual y la de la inscripción gratuita.

## 1. Crear el proyecto (gratis)

1. Entra en [supabase.com](https://supabase.com) y crea una cuenta.
2. **New project**. Nombre: `farrach-performance`. Región: la más cercana disponible (por ejemplo,
   *East US* o *São Paulo*). Guarda la contraseña de la base de datos en un lugar privado.
3. Espera a que el proyecto esté listo (1–2 minutos).

## 2. Ejecutar las migraciones

**Forma rápida:** pega todo `supabase/instalar_todo.sql` (las 4 migraciones juntas) en **SQL Editor → New query**
y pulsa **Run** una sola vez. Al final aparece el código de instalación.

O bien, una por una:

1. En el proyecto, abre **SQL Editor → New query**.
2. Copia **todo** el contenido de `supabase/migrations/20261217000000_farrach_performance.sql`, pégalo y pulsa **Run**.
3. Haz lo mismo con `supabase/migrations/20261218000000_pago_con_tarjeta.sql` (enlace de pago con tarjeta)
   con `supabase/migrations/20261219000000_musica.sql` (música que eliges desde tu panel y carpeta `music` para tus audios)
   con `supabase/migrations/20261220000000_ranking.sql` (lugar de cada cliente en el ranking del mes)
   y con `supabase/migrations/20261222000000_inscripcion_gratuita.sql` (inscripción gratuita o de cortesía).
Al final de la primera aparece una fila con `setup_code` (por ejemplo `QB95K-B6Y4V`). **Ese es tu código de
   instalación**: lo necesitas una sola vez para crear tu cuenta de administrador. No lo compartas.

Si lo pierdes, ejecútalo de nuevo en el SQL Editor:

```sql
select setup_code from app_private.config;
```

## 3. Ajustes de autenticación

En **Authentication → Sign In / Providers → Email**:

- **Enable email provider**: activado.
- **Allow new users to sign up**: **activado**. Es necesario: el servidor rechaza por sí mismo cualquier
  registro sin un código de instalación o de activación válido.
- **Confirm email**: **desactivado** (recomendado). El código de activación ya demuestra que la persona es
  quien dice ser, porque se lo entregas tú. Si lo dejas activado, el cliente tendrá que abrir además un
  enlace en su correo, y el correo gratuito de Supabase tiene un límite bajo de envíos por hora.

## 4. Conectar la app

En **Project Settings → API** copia:

- **Project URL** → `EXPO_PUBLIC_SUPABASE_URL`
- **anon public** key → `EXPO_PUBLIC_SUPABASE_ANON_KEY`

La clave *anon* es pública por diseño (va dentro de la app); la seguridad la dan las políticas del servidor.
**Nunca pongas la clave `service_role`** en la app ni en el repositorio: da acceso total a la base de datos.

Para probar en tu computadora, copia `.env.example` como `.env` y rellena los dos valores:

```bash
cp .env.example .env
```

Para compilar con EAS, añade las dos variables a **cada** perfil de `eas.json` (`cliente-apk`,
`entrenador-apk` y `cliente-play`), junto a la variante que ya tienen. Por ejemplo:

```json
"cliente-play": {
  "android": { "buildType": "app-bundle" },
  "env": {
    "EXPO_PUBLIC_APP_VARIANT": "cliente",
    "EXPO_PUBLIC_SUPABASE_URL": "https://TU-PROYECTO.supabase.co",
    "EXPO_PUBLIC_SUPABASE_ANON_KEY": "TU-CLAVE-ANON"
  }
}
```

Las dos apps deben apuntar al **mismo** proyecto. Después compila:

```bash
npx eas-cli@latest build --platform android --profile cliente-play
```

Puedes comprobar el modo en **Ajustes** del panel: dice *Modo en línea* y el servidor al que se conecta.

## 5. Primer uso

Hay dos apps: **FARRACH COACH** para ti y **FARRACH PERFORMANCE** para tus clientes. La app de clientes no
tiene panel ni deja ingresar al administrador; la del entrenador no deja ingresar a clientes.

1. Abre **FARRACH COACH**: muestra la pantalla de instalación. Escribe tus datos, una contraseña y el **código de
   instalación**. Esa cuenta queda como único administrador.
2. Crea tus sesiones, rutinas y precios desde el panel.

## Flujo de un cliente

1. El cliente instala **FARRACH PERFORMANCE** y pulsa **Solicitar inscripción**. La solicitud aparece en tu panel.
2. El cliente toca **Pagar con tarjeta**, paga en la página de tu proveedor y te envía el comprobante. En la inscripción: **Registrar pago** y,
   cuando verificas que lo recibiste, **Confirmar pago**.
3. **Confirmar y activar cuenta**: la app muestra un **código de activación**. Entrégaselo en persona o por
   un canal privado (por ejemplo, WhatsApp al 7008-1490 del cliente). No se vuelve a mostrar; si se pierde
   o vence, usa **Nuevo código de activación**.
4. El cliente abre la app → **Tengo un código · Activar mi cuenta**, escribe su correo, el código y crea su
   contraseña.

**Si olvida su contraseña:** en su ficha pulsa **Código para restablecer contraseña** y entrégale el código.
Él entra en **Ingresar → Tengo un código para restablecer**.

**Suspender:** en la ficha del cliente, **Suspender cuenta**. Queda fuera de inmediato y no puede volver a
ingresar hasta que lo reactives.

## Límites que conviene conocer

- **Plan gratuito de Supabase**: el proyecto se *pausa* tras una semana sin actividad; se reactiva desde el
  panel de Supabase. Con clientes usando la app a diario no suele ocurrir. Revisa los límites vigentes del
  plan en supabase.com antes de abrir la app al público.
- **Necesita internet.** En modo en línea, sin conexión la app muestra *Sin conexión* y un botón para
  reintentar; no guarda cambios sin conexión.
- **Copias de seguridad.** El plan gratuito no incluye copias automáticas descargables. *Exportar copia de
  seguridad* (Ajustes) descarga los datos que ve el administrador.
- **Datos del modo local.** Lo que hayas creado en modo local no pasa solo al servidor.

## Pruebas del servidor

`tests/backend/backend.e2e.ts` comprueba las reglas contra un servidor real: instalación, acceso anónimo,
reglas de pago, aislamiento de datos, 6 plazas con 8 reservas simultáneas, código de restablecimiento,
eliminación de cuenta y eliminación de un cliente por el admin. Se ejecutan contra un Supabase local
(`supabase start`, requiere Docker) **recién creado**, nunca contra el proyecto real, porque crean y borran
cuentas:

```bash
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=<anon local> SETUP_CODE=<código> npm run test:backend
```

Añade `TEST_STORAGE=1` si tu servidor local tiene activado el almacenamiento (Storage), para probar también la subida de audio.
