# Acceso privado a Job Radar

GitHub OAuth valida la única cuenta autorizada por su ID numérico. El flujo
usa `state` y PKCE S256. El token de GitHub se descarta después de consultar
la identidad. PostgreSQL guarda únicamente el SHA-256 del token aleatorio de
Job Radar, el ID de GitHub y las fechas de la sesión. La cookie `__Host-jr_session`
es HttpOnly, Secure y SameSite=Lax. Expira a los siete días y el cierre de sesión
elimina su fila. [Documentación de GitHub OAuth](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)

## Activar en producción

1. Crea una **OAuth App exclusiva para Job Radar** en GitHub. Usa como Homepage
   URL el origen canónico de producción y registra `<origen>/auth/github/callback`
   como callback. Deja desactivado Device Flow y genera el Client secret. Para
   obtener tu ID consulta `https://api.github.com/users/<tu-login>` y copia `id`.
   [Registro de una OAuth App](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)
2. Comprueba los pendientes y aplica la migración `007` con la credencial del
   migrador. La migración crea `public.web_sessions` y su índice de expiración.

   ```bash
   python3 scripts/migrate.py --status
   python3 scripts/migrate.py
   python3 scripts/migrate.py --check
   ```

3. Crea `job_radar_web_sessions` por SQL con el propietario de la base.
   Sustituye `neondb` por el nombre real de la base y usa una contraseña temporal
   aleatoria en `psql`. Después restablece la contraseña en Neon y habilita LOGIN.
   [Roles restringidos en Neon](https://neon.com/docs/manage/roles#create-a-restricted-role-without-exposing-its-password)

   ```sql
   CREATE ROLE job_radar_web_sessions NOLOGIN PASSWORD '<contraseña temporal aleatoria>';
   GRANT CONNECT ON DATABASE neondb TO job_radar_web_sessions;
   GRANT USAGE ON SCHEMA public TO job_radar_web_sessions;
   GRANT SELECT, INSERT, DELETE ON TABLE public.web_sessions TO job_radar_web_sessions;
   ```

   ```sql
   ALTER ROLE job_radar_web_sessions LOGIN;
   ```

   Conéctate como `job_radar_web_sessions` para comprobar los permisos efectivos.
   Espera `true` para las tres operaciones de sesión y `false` para el resto.
   `WEB_DATABASE_URL` sigue usando `job_radar_web_ro` para las lecturas de `jobs`.

   ```sql
   SELECT current_user,
          has_table_privilege(current_user, 'public.web_sessions', 'SELECT') AS read_sessions,
          has_table_privilege(current_user, 'public.web_sessions', 'INSERT') AS create_sessions,
          has_table_privilege(current_user, 'public.web_sessions', 'DELETE') AS revoke_sessions,
          has_table_privilege(current_user, 'public.web_sessions', 'UPDATE') AS update_sessions,
          has_table_privilege(current_user, 'public.jobs', 'SELECT') AS read_jobs,
          pg_has_role(current_user, 'neon_superuser', 'MEMBER') AS neon_superuser;
   ```

4. Añade estas variables de servidor al entorno **Production** de Vercel.
   Las previews sin esas variables muestran el login desactivado.
   [Variables de entorno en Vercel](https://vercel.com/docs/environment-variables)

   | Variable | Valor |
   | --- | --- |
   | `GITHUB_CLIENT_ID` | ID de la OAuth App. |
   | `GITHUB_CLIENT_SECRET` | Secreto de la OAuth App. |
   | `AUTH_GITHUB_USER_ID` | ID numérico de tu cuenta. |
   | `AUTH_ORIGIN` | Origen HTTPS canónico, sin barra final. |
   | `AUTH_SESSION_DATABASE_URL` | URL con TLS y el pooler de Neon para `job_radar_web_sessions`. |

5. Activa **Standard Protection** con **Vercel Authentication** y comprueba
   que las URL de despliegues anteriores quedan restringidas. El dominio
   de producción usará el login de Job Radar. [Protección de despliegues](https://vercel.com/docs/deployment-protection#standard-protection)
6. Despliega cuando la migración, el rol y las variables estén listos. Comprueba
   en una ventana privada que `/` y `/ats` redirigen a `/login`, y que
   `/api` y `/semantic/manifest.json` devuelven 401. Entra con GitHub, abre el
   radar y prueba e5 en el ATS. Pulsa «Salir» y vuelve a abrir `/ats`.

## Desarrollo local

Usa una base desechable y aplica las mismas migraciones. Crea el rol de
sesiones y una segunda OAuth App para `http://localhost:3000/auth/github/callback`.
Configura `web/.env.local` con `AUTH_ORIGIN=http://localhost:3000` y abre la web
en ese origen. Para un navegador que requiera HTTPS para las cookies Secure,
sirve la web con HTTPS local y registra ese origen en el callback.

## Revocación y diagnóstico

- Para cerrar todas las sesiones, ejecuta `DELETE FROM public.web_sessions;`
  con el propietario. Si cambias `AUTH_GITHUB_USER_ID`, la web rechaza las
  sesiones de la cuenta anterior al desplegar el nuevo valor.
- Si `/login` muestra que falta configuración, revisa las cinco variables.
  Si GitHub autoriza y falla la creación de la sesión, revisa `007`, la
  conexión `AUTH_SESSION_DATABASE_URL` y los permisos del rol.
- Si revocas la autorización de la OAuth App en GitHub, elimina también las
  sesiones de Job Radar que quieras cerrar.
