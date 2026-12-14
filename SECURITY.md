# Seguridad de KALLPA

## Reglas del equipo
1. **Nunca subir secretos.** Claves y contraseñas van solo en `.env` (tu PC) o en el panel de Render. `.env` está en `.gitignore`.
2. **Repositorio privado** en GitHub, con verificación en dos pasos (2FA) activada en todas las cuentas del grupo.
3. **Cada uno usa su propia clave de Groq.** Si una clave se filtra, se revoca en https://console.groq.com y se crea otra.
4. **Instalar solo con** `pip install --require-hashes -r requirements.lock`. No instalar paquetes sueltos sin revisarlos (ver abajo).
5. **Pendiente personal:** revocar el token de GitHub que quedó guardado en `C:\Proyecto_Delivery_Distribuido\.git\config` y usar el inicio de sesión de Git Credential Manager.

## Controles implementados
| Riesgo | Control |
|---|---|
| Paquetes maliciosos (como los ataques de 2026 a PyPI) | Dependencias mínimas; versiones fijadas con huella SHA-256; espera de 7 días antes de aceptar versiones nuevas; `pip-audit` y búsqueda de archivos `.pth` en cada subida; sin SDKs de IA (se usa HTTP directo) |
| GitHub Actions comprometidas | Acciones fijadas por SHA de commit, permisos de solo lectura, sin secretos en CI, `persist-credentials: false` |
| Robo de contraseñas | scrypt con sal; mensajes de error iguales para usuario inexistente o clave incorrecta; bloqueo de 15 min tras 5 intentos; límite de intentos por IP (en Render se toma de `CF-Connecting-IP`, que fija Cloudflare, y no de `X-Forwarded-For`, que el visitante puede inventar) |
| Robo de sesión | Token aleatorio de 256 bits; en la base solo se guarda su hash; cookie `HttpOnly`, `SameSite=Strict` y `Secure` en producción; expira en 8 h |
| CSRF | Toda escritura exige la cabecera `X-KALLPA` y el mismo origen |
| XSS | La página nunca usa `innerHTML`; política CSP estricta sin scripts en línea |
| Clickjacking / sniffing | `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff` |
| Ataques de cabecera Host | Solo dominios permitidos (Render se detecta solo) |
| Abuso / costo de la IA | Límite general por IP y de 20 mensajes por minuto en el chat; cuerpo máximo de 64 KB |
| Acceso indebido | Roles (alumno, consejero, docente, admin) revisados en cada ruta; el docente solo ve datos agregados |
| Manipulación del modelo (*prompt injection*) | Detección de intentos; el material se marca como "datos, no órdenes"; **el filtro de código corre en Python sobre la respuesta**, aunque el modelo desobedezca |
| Fuga de datos personales a la IA externa | Se enmascaran correos, DNI, celulares, códigos de alumno y el nombre cuando el alumno se presenta, antes de enviar texto a Groq. Un nombre escrito en otro lugar no se puede reconocer: la página lo advierte |
| Archivos de modelo manipulados (pickle) | Solo se cargan modelos generados por el propio proyecto y verificados con SHA-256 |
| Crisis emocional | Protocolo con texto fijo (nunca generado por la IA), Línea 113 opción 5 y derivación prioritaria a una persona |
| Trazabilidad | Auditoría de inicios de sesión, decisiones del consejero, check-ins y derivaciones |
| Errores | Mensajes genéricos al usuario; `/docs` desactivado en producción |

## Datos personales (Ley 29733)
- Solo IDs seudónimos. Para datos reales: `kallpa.web.security.pseudonymize()` (HMAC-SHA256 con `KALLPA_PSEUDO_KEY`).
- No se guardan nombres, DNI ni el texto de las conversaciones; del tutor solo se registran tema, nivel de ayuda y proveedor.
- Los datos de esta demo son simulados.

## Reportar un problema
Escribe al grupo por el canal privado (no abras un issue público con detalles del fallo).
