/**
 * ============================================================================
 * CONFIGURACIÓN DE FIREBASE FIRESTORE (SINCRONIZACIÓN EN LA NUBE)
 * ============================================================================
 *
 * Para activar el guardado en la nube y sincronizar entre cualquier celular
 * o computadora:
 *   1. Ve a https://console.firebase.google.com/ y crea un proyecto gratuito.
 *   2. En "Compilación" -> "Firestore Database", crea la base de datos.
 *   3. En Configuración del Proyecto (ícono de engranaje) -> "Tus apps" -> Web (</>),
 *      copia el objeto `firebaseConfig` y reemplaza los valores de abajo.
 *
 * Mientras estos valores sigan como ejemplo ("TU_API_KEY", etc.), la aplicación
 * funcionará automáticamente en "Modo local" guardando todo en el navegador.
 */

const FIREBASE_CONFIG = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROYECTO.firebaseapp.com",
  projectId: "TU_PROYECTO",
  storageBucket: "TU_PROYECTO.appspot.com",
  messagingSenderId: "TU_MESSAGING_SENDER_ID",
  appId: "TU_APP_ID"
};

// Nombre de la colección en Firestore donde se guardarán los recibos mensuales
const FIRESTORE_COLLECTION = "recibos_luz";

// Clave de respaldo local (funciona sin internet o antes de configurar Firebase)
const LOCAL_RECORDS_KEY = "luz_familiar_records_v1";

(function initFirebaseService() {
  let db = null;
  let mode = "local";
  let initMessage = "Configura firebase-config.js para sincronizar entre dispositivos.";

  function isConfigured() {
    return Boolean(
      FIREBASE_CONFIG &&
      FIREBASE_CONFIG.apiKey &&
      FIREBASE_CONFIG.projectId &&
      !String(FIREBASE_CONFIG.apiKey).startsWith("TU_") &&
      !String(FIREBASE_CONFIG.projectId).startsWith("TU_")
    );
  }

  function readLocalRecords() {
    try {
      const raw = localStorage.getItem(LOCAL_RECORDS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      console.warn("No se pudieron leer los registros locales:", err);
      return [];
    }
  }

  function writeLocalRecords(records) {
    try {
      localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(records));
    } catch (err) {
      console.warn("No se pudo guardar en localStorage:", err);
    }
  }

  function sortRecordsDesc(records) {
    return [...records].sort((a, b) => {
      if ((b.year || 0) !== (a.year || 0)) return (b.year || 0) - (a.year || 0);
      if ((b.month || 0) !== (a.month || 0)) return (b.month || 0) - (a.month || 0);
      return String(b.exactDate || "").localeCompare(String(a.exactDate || ""));
    });
  }

  function init() {
    if (!isConfigured()) {
      mode = "local";
      initMessage =
        "La app está funcionando en Modo Local (solo en este dispositivo).\n\n" +
        "Para sincronizar en la nube con toda la familia, pega tus credenciales de Firebase en el archivo firebase-config.js.";
      return { mode, message: initMessage };
    }

    if (typeof window.firebase === "undefined" || !window.firebase.firestore) {
      mode = "local";
      initMessage =
        "No se pudo cargar el SDK de Firebase (posiblemente sin conexión a internet). Usando respaldo local.";
      return { mode, message: initMessage };
    }

    try {
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(FIREBASE_CONFIG);
      }
      db = window.firebase.firestore();
      // Habilitar caché offline cuando el navegador lo permite
      db.enablePersistence({ synchronizeTabs: true }).catch(() => {
        // Ignorar si hay múltiples pestañas o modo incógnito
      });
      mode = "cloud";
      initMessage =
        "Conectado a Firebase Firestore.\n\nTodos los recibos que guardes se sincronizan automáticamente en cualquier celular o computadora.";
    } catch (err) {
      console.error("Error iniciando Firebase:", err);
      db = null;
      mode = "local";
      initMessage =
        "Hubo un problema al conectar con Firebase. Revisa tus credenciales en firebase-config.js. Se usará el respaldo local temporalmente.";
    }

    return { mode, message: initMessage };
  }

  function subscribeRecords(onData, onError) {
    // Entregar inmediatamente lo que haya en caché local para sensación instantánea
    onData(sortRecordsDesc(readLocalRecords()));

    if (mode !== "cloud" || !db) {
      return function unsubscribeNoop() {};
    }

    try {
      return db.collection(FIRESTORE_COLLECTION).onSnapshot(
        (snapshot) => {
          const list = [];
          snapshot.forEach((doc) => {
            list.push({ id: doc.id, ...doc.data() });
          });
          const sorted = sortRecordsDesc(list);
          writeLocalRecords(sorted);
          onData(sorted);
        },
        (err) => {
          console.error("Error escuchando Firestore:", err);
          if (typeof onError === "function") onError(err);
        }
      );
    } catch (err) {
      console.error("No se pudo suscribir a Firestore:", err);
      if (typeof onError === "function") onError(err);
      return function unsubscribeNoop() {};
    }
  }

  async function saveRecord(record) {
    const cleanRecord = {
      ...record,
      updatedAt: new Date().toISOString()
    };

    // Actualizar respaldo local siempre
    const current = readLocalRecords().filter((r) => r.id !== cleanRecord.id);
    current.push(cleanRecord);
    writeLocalRecords(sortRecordsDesc(current));

    if (mode === "cloud" && db) {
      await db.collection(FIRESTORE_COLLECTION).doc(cleanRecord.id).set(cleanRecord);
      return { syncedToCloud: true, record: cleanRecord };
    }

    return { syncedToCloud: false, record: cleanRecord };
  }

  async function deleteRecord(recordId) {
    const updated = readLocalRecords().filter((r) => r.id !== recordId);
    writeLocalRecords(updated);

    if (mode === "cloud" && db) {
      await db.collection(FIRESTORE_COLLECTION).doc(recordId).delete();
      return { syncedToCloud: true };
    }

    return { syncedToCloud: false };
  }

  function getStatus() {
    return { mode, message: initMessage };
  }

  window.FirebaseService = {
    init,
    isConfigured,
    getStatus,
    subscribeRecords,
    saveRecord,
    deleteRecord,
    readLocalRecords
  };
})();
