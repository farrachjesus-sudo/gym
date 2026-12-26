# Entrar con Google o con Apple (iPhone)

La app y la web ya tienen los botones. Cada uno **aparece solo cuando lo activas** en Supabase; no hay que instalar nada de nuevo.
Las claves se escriben únicamente en Supabase: **nunca en la app, en este repositorio ni en un chat**.

## 1. Direcciones de regreso (una sola vez)

Supabase → **Authentication → URL Configuration**:

- **Site URL:** `https://farrachjesus-sudo.github.io/gym/`
- **Redirect URLs** (agrega las dos): `https://farrachjesus-sudo.github.io/gym/entrar` y `farrachcliente://entrar`

## 2. Google (gratis)

1. Entra en <https://console.cloud.google.com/> y crea un proyecto llamado `FARRACH PERFORMANCE`.
2. **Google Auth Platform → Branding:** nombre de la app, tu correo de soporte y de contacto. **Audience:** *External* y luego **Publish app**.
3. **Clients → Create client → Web application.** En **Authorized redirect URIs** pega:
   `https://emxfrcrjcnqvckpugbyx.supabase.co/auth/v1/callback`
4. Copia el **Client ID** y el **Client secret** en Supabase → **Authentication → Sign In / Providers → Google**, activa **Enable** y guarda.

## 3. Apple (cuenta de desarrollador, 99 USD al año)

1. En <https://developer.apple.com/account> crea un **App ID** con *Sign in with Apple* y un **Services ID** con el dominio
   `emxfrcrjcnqvckpugbyx.supabase.co` y la misma dirección `…/auth/v1/callback` del paso anterior.
2. Crea una **clave** de *Sign in with Apple* y genera el *client secret* como explica Supabase.
3. Pégalos en Supabase → **Authentication → Sign In / Providers → Apple**. Ese secreto vence cada 6 meses y hay que renovarlo.

Sin Apple, un cliente con iPhone puede entrar con Google o con su usuario y contraseña.

## Cómo se evita la confusión de cuentas

- Google siempre pregunta **con qué cuenta** quieres entrar.
- Quien entra por primera vez elige su **nombre de usuario único** y acepta la política de privacidad; luego paga como todos.
- Si el correo ya tenía cuenta con contraseña, se une a esa misma cuenta y la contraseña anterior deja de servir. Así nadie
  que hubiera registrado antes un correo ajeno conserva el acceso.
- El entrenador no entra con Google: su app solo acepta correo y contraseña.
