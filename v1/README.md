# Calculadora de Recibo de Luz Familiar (v1)

Aplicación web práctica y responsiva en HTML5, CSS3 y JavaScript puro para dividir el recibo mensual de luz en **Soles (S/)** entre varias familias de una casa, con pantalla de acceso por PIN y sincronización en la nube mediante **Firebase Firestore**.

## Archivos incluidos

- `index.html` — Estructura principal, pantalla de bloqueo por PIN y secciones de cálculo.
- `styles.css` — Diseño moderno, accesible y 100% responsivo (tabla en PC, tarjetas en celular).
- `app.js` — Lógica de acceso por PIN, cálculo en tiempo real, resumen para WhatsApp e historial.
- `firebase-config.js` — Conexión con Firebase Firestore y respaldo automático local (`localStorage`).

---

## 1. Cambiar el PIN de acceso familiar

Abre `app.js` y edita la **primera línea**:

```js
const PIN_FAMILIAR = "1234"; // 👈 CAMBIA AQUÍ EL PIN DE 4 DÍGITOS PARA EL ACCESO FAMILIAR
```

---

## 2. Configurar guardado en la nube (Firebase Firestore)

Mientras no configures Firebase, la app funciona en **Modo local** (guardando los recibos en el navegador). Para sincronizar entre todos los celulares y computadoras de la familia:

1. Entra a [Firebase Console](https://console.firebase.google.com/) y crea un proyecto nuevo (plan gratuito Spark).
2. Ve a **Compilación → Firestore Database** y haz clic en **Crear base de datos** (puedes iniciar en modo de prueba o configurar las reglas abajo).
3. Ve a **Configuración del proyecto (⚙️) → Tus apps → Web (`</>`)**, registra la app y copia el objeto `firebaseConfig`.
4. Abre `firebase-config.js` y reemplaza los valores de `FIREBASE_CONFIG`.

### Reglas sugeridas para Firestore (uso familiar privado)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /recibos_luz/{document=**} {
      allow read, write: if true;
    }
  }
}
```

*(Nota: la pantalla de PIN protege el acceso casual dentro de la familia; no guardes datos bancarios sensibles en la base de datos.)*

---

## 3. Subir a GitHub Pages

1. Crea un repositorio en GitHub y sube los archivos de esta carpeta `v1` (`index.html`, `styles.css`, `app.js`, `firebase-config.js`).
2. En tu repositorio ve a **Settings → Pages**.
3. En **Source**, elige `Deploy from a branch`, selecciona tu rama (`main`) y la carpeta correspondiente (`/root` o `/v1` si usas subcarpeta).
4. Guarda los cambios y en pocos segundos tendrás tu enlace público listo para abrir desde cualquier celular o computadora.
