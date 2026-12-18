# Guía de configuración de Firebase para Graphy iEdu

Esta guía explica paso a paso dónde activar cada servicio necesario en **Firebase Console**, de dónde obtener cada variable de entorno `VITE_FIREBASE_*` y cómo publicar las reglas de seguridad ([`firestore.rules`](firestore.rules)) para que la aplicación funcione de forma estática con múltiples docentes y tablets en el aula.

> **Nota:** Si no configuras estas variables, la aplicación seguirá funcionando en **modo 100 % local/offline** mediante exportación e importación manual de archivos `.json`.

---

## 1. Crear un proyecto en Firebase Console

1. Entra en [Firebase Console](https://console.firebase.google.com/) con una cuenta de Google.
2. Pulsa **Crear un proyecto** (o **Agregar proyecto**).
3. Introduce un nombre (por ejemplo, `graphy-iedu-colegio`).
4. Google Analytics es opcional (puedes desactivarlo si no lo necesitas) y pulsa **Crear proyecto**.

---

## 2. Registrar la app Web y obtener las variables `VITE_FIREBASE_*`

Aquí es de donde salen los 6 valores necesarios para tu archivo `.env` (basado en [`.env.example`](.env.example)):

1. Dentro de tu proyecto, en la pantalla principal (**Descripción general del proyecto / Project Overview**), pulsa el icono web **`</>`** (o ve al engranaje arriba a la izquierda **⚙ → Configuración del proyecto / Project settings** y baja hasta la sección **Tus apps / Your apps**).
2. Pulsa **Agregar app → Web (`</>`)**.
3. Dale un apodo (por ejemplo, `Graphy iEdu Web`). No es obligatorio marcar *Firebase Hosting* si vas a publicar en GitHub Pages, Netlify u otro servidor estático. Pulsa **Registrar app**.
4. Firebase mostrará un bloque de código llamado `firebaseConfig` con este aspecto:

```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "tu-proyecto.firebaseapp.com",
  projectId: "tu-proyecto",
  storageBucket: "tu-proyecto.firebasestorage.app",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef123456"
};
```

5. Copia cada propiedad al archivo `.env` en la raíz del repositorio (puedes duplicar `.env.example` como `.env`):

| Propiedad en `firebaseConfig` | Variable en `.env` | Uso en [`src/services/firebaseClient.ts`](src/services/firebaseClient.ts) |
| :--- | :--- | :--- |
| `apiKey` | `VITE_FIREBASE_API_KEY` | Identifica la app web ante la API de Firebase |
| `authDomain` | `VITE_FIREBASE_AUTH_DOMAIN` | Dominio OAuth para el inicio de sesión de docentes |
| `projectId` | `VITE_FIREBASE_PROJECT_ID` | ID del proyecto donde reside Firestore |
| `storageBucket` | `VITE_FIREBASE_STORAGE_BUCKET` | Identificador de bucket del proyecto |
| `messagingSenderId` | `VITE_FIREBASE_MESSAGING_SENDER_ID` | ID del remitente de configuración del proyecto |
| `appId` | `VITE_FIREBASE_APP_ID` | Identificador único de esta app web |

> **Importante sobre seguridad:** En aplicaciones web estáticas con Vite, las variables `VITE_*` se incrustan en el JavaScript compilado en `dist/` y son públicas por diseño. **La seguridad y el aislamiento entre docentes NO dependen de ocultar estas claves**, sino de **Firebase Authentication** y las reglas de [`firestore.rules`](firestore.rules).

---

## 3. Activar Firebase Authentication (acceso de docentes)

Los alumnos **no necesitan cuenta** en las tablets; la autenticación es únicamente para que cada docente tenga su espacio privado en `/#/docente` ([`src/screens/TeacherDashboard.tsx`](src/screens/TeacherDashboard.tsx)).

1. En el menú lateral izquierdo de Firebase Console, entra en **Compilación (Build) → Authentication**.
2. Pulsa **Comenzar (Get started)**.
3. En la pestaña **Sign-in method (Método de acceso)**, activa los proveedores que quieras ofrecer a los docentes:
   - **Correo electrónico/contraseña (Email/Password)**:
     - Haz clic en *Correo electrónico/contraseña*, activa el interruptor **Habilitar** (no hace falta activar "Vínculo de correo electrónico sin contraseña") y pulsa **Guardar**.
   - **Google**:
     - Haz clic en *Google*, activa **Habilitar**, selecciona un **Correo electrónico de asistencia del proyecto** (el tuyo de docente/administrador) y pulsa **Guardar**.
4. **Dominios autorizados (imprescindible para Google Sign-In al publicar)**:
   - Ve a la pestaña **Settings (Configuración) → Authorized domains (Dominios autorizados)**.
   - Verifica que `localhost` esté en la lista (viene por defecto para pruebas locales).
   - Cuando publiques la web estática, pulsa **Add domain (Agregar dominio)** y añade únicamente el host de tu web (por ejemplo `mi-colegio.netlify.app` o `usuario.github.io`), **sin `https://` ni rutas ni puertos**. Si falta el dominio, el botón *"Continuar con Google"* dará error `auth/unauthorized-domain`.

---

## 4. Activar Cloud Firestore y publicar las reglas de seguridad

1. En el menú lateral izquierdo, entra en **Compilación (Build) → Firestore Database**.
2. Pulsa **Crear base de datos (Create database)**.
3. Elige edición **Standard** (si te lo solicita) y selecciona la ubicación más cercana a tu colegio (por ejemplo, `europe-west1` o `eur3` en Europa). Pulsa **Siguiente**.
4. Selecciona **Iniciar en modo de producción (Start in production mode)** y pulsa **Crear** *(si la creas en modo prueba, caduca a los 30 días y no aísla a los docentes; nosotros sustituiremos las reglas enseguida)*.
5. Una vez creada la base de datos, entra en la pestaña **Reglas (Rules)** en la parte superior.
6. Borra el contenido por defecto, pega **íntegramente** el contenido del archivo [`firestore.rules`](firestore.rules) de este repositorio y pulsa **Publicar (Publish)**.

*(Alternativa por terminal si usas Firebase CLI:)*

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use <TU_PROJECT_ID>
npx -y firebase-tools@latest deploy --only firestore:rules
```

> **Sobre índices compuestos:** Las consultas de [`src/services/classroomService.ts`](src/services/classroomService.ts) filtran únicamente por `where('teacherId', '==', ...)` y ordenan en cliente, por lo que **no requieren crear índices compuestos adicionales** en Firestore.

---

## 5. Compilar y publicar como web estática

### Desarrollo local

1. Crea tu archivo `.env` en la raíz a partir de `.env.example` con los 6 valores obtenidos en el paso 2.
2. Ejecuta:

```bash
npm install
npm run dev
```

### Publicación estática (`dist/`)

Como Vite inyecta las variables `VITE_FIREBASE_*` **durante la compilación**, asegúrate de tener configurado el `.env` (o las variables de entorno en tu plataforma CI/CD como GitHub Actions, Netlify, Cloudflare Pages o Vercel) antes de ejecutar:

```bash
npm run build
```

Sube el contenido completo de la carpeta `dist/` a tu servidor estático. Como la app usa `HashRouter` (`/#/docente`, `/#/editor`, `/#/?prueba=CODIGO`), **no requiere configuración especial de redirecciones en el servidor**.

---

## 6. Comprobación rápida tras configurar

1. Abre `/#/docente` e inicia sesión o registra una cuenta docente de prueba.
2. Crea una prueba (ej. `"1ºA - Minúsculas"`): se generará un código (ej. `AULA-7K2M9`) y su código QR.
3. Abre el enlace del QR en otra ventana (o en modo incógnito / una tablet), introduce **Nombre** y **Apellidos** de un alumno y completa una letra (probando también algún trazo erróneo).
4. Comprueba en la ventana del docente que el alumno aparece en tiempo real con su precisión, errores y reproducción en `StrokeReplayModal`.
5. *(Prueba de aislamiento)* Abre otra sesión privada en `/#/docente` con un **segundo correo docente**: comprobarás que no ve las pruebas ni los alumnos del primer docente.
