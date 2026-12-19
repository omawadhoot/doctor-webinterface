/**
 * Kokoro-82M Web Worker Interface
 * Communicates with isolated background thread worker so main UI thread never freezes.
 */

let worker = null;
let currentRequestId = 0;
const pendingCallbacks = new Map();

function initWorker() {
  if (!worker) {
    worker = new Worker(new URL('./kokoroWorker.js', import.meta.url), { type: 'module' });
    
    worker.onmessage = (e) => {
      const { type, audioBlob, progress, status, error, id } = e.data;
      const callback = pendingCallbacks.get(id);
      
      if (!callback) return;

      if (type === 'PROGRESS') {
        if (callback.onProgress) callback.onProgress({ status: 'progress', progress: progress / 100 });
      } else if (type === 'STATUS') {
        if (callback.onStatus) callback.onStatus(status);
      } else if (type === 'SUCCESS') {
        const audioUrl = URL.createObjectURL(audioBlob);
        pendingCallbacks.delete(id);
        callback.resolve(audioUrl);
      } else if (type === 'ERROR') {
        pendingCallbacks.delete(id);
        callback.reject(new Error(error));
      }
    };

    worker.onerror = (err) => {
      console.error("[KokoroWorkerManager] Worker error:", err);
      pendingCallbacks.forEach((cb) => cb.reject(err));
      pendingCallbacks.clear();
    };

    // Eagerly pre-warm background thread
    worker.postMessage({ type: 'INIT' });
  }
  return worker;
}

// Automatically start background worker pre-warm on module load
if (typeof window !== 'undefined') {
  initWorker();
}

export function generateKokoroSpeechWorker(text, voice = 'af_heart', onProgress, onStatus) {
  return new Promise((resolve, reject) => {
    try {
      const workerInstance = initWorker();
      const id = ++currentRequestId;

      pendingCallbacks.set(id, { resolve, reject, onProgress, onStatus });

      workerInstance.postMessage({
        type: 'GENERATE',
        text,
        voice,
        id
      });
    } catch (err) {
      reject(err);
    }
  });
}
