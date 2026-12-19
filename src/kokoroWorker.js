import { KokoroTTS } from 'kokoro-js';
import { env } from '@xenova/transformers';

// Enable browser CacheStorage and IndexedDB persistence inside Web Worker
env.useBrowserCache = true;
env.allowLocalModels = true;

let ttsInstance = null;

async function loadModel() {
  if (ttsInstance) return ttsInstance;

  // Try WebGPU GPU acceleration first for instant sub-second neural inference
  try {
    console.log("[KokoroWorker] Attempting WebGPU hardware acceleration load...");
    ttsInstance = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-ONNX", {
      dtype: "q8",
      device: "webgpu"
    });
    console.log("[KokoroWorker] WebGPU model loaded successfully.");
    return ttsInstance;
  } catch (gpuErr) {
    console.warn("[KokoroWorker] WebGPU unavailable, falling back to WebAssembly CPU execution:", gpuErr);
    ttsInstance = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-ONNX", {
      dtype: "q8",
      device: "wasm"
    });
    return ttsInstance;
  }
}

self.onmessage = async (e) => {
  const { type, text, voice, id } = e.data;

  if (type === 'INIT') {
    try {
      await loadModel();
      self.postMessage({ type: 'INIT_SUCCESS' });
    } catch (err) {
      console.warn("[KokoroWorker] Eager pre-warm failed silently:", err);
    }
    return;
  }

  if (type === 'GENERATE') {
    try {
      if (!ttsInstance) {
        self.postMessage({ type: 'STATUS', status: 'LOADING_MODEL', id });
        await loadModel();
      }

      self.postMessage({ type: 'STATUS', status: 'SYNTHESIZING', id });
      
      // Enforce American English voice profiles (af_heart for female, am_adam for male)
      const targetVoice = voice && (voice.startsWith('af_') || voice.startsWith('am_') || voice.startsWith('bf_') || voice.startsWith('bm_')) 
        ? voice 
        : 'af_heart';

      const audio = await ttsInstance.generate(text, {
        voice: targetVoice,
        speed: 1.0,
        language: 'en-us'
      });

      const audioBlob = audio.toBlob();
      
      self.postMessage({
        type: 'SUCCESS',
        audioBlob,
        id
      });
    } catch (error) {
      console.error("[KokoroWorker] Error in worker:", error);
      self.postMessage({
        type: 'ERROR',
        error: error.message || 'Synthesis failed',
        id
      });
    }
  }
};
