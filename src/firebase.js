import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  doc, 
  onSnapshot, 
  updateDoc, 
  addDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';

// Check if we have Firebase config in environment variables
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const isFirebaseConfigured = 
  firebaseConfig.apiKey && 
  firebaseConfig.apiKey !== 'YOUR_API_KEY' &&
  firebaseConfig.projectId;

let app;
let firestoreDb;
let firestorage;
let usingMock = true;

// A tiny valid 1-second base64 WAV sound file to mock patient voice messages
const MOCK_AUDIO_BASE64 = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    firestoreDb = getFirestore(app);
    firestorage = getStorage(app);
    usingMock = false;
    console.log("🔥 Firebase initialized successfully.");
  } catch (error) {
    console.warn("⚠️ Firebase configuration error, falling back to Local Storage Mock.", error);
    usingMock = true;
  }
} else {
  console.log("ℹ️ No Firebase credentials found. Running in Local Storage Mock mode.");
  usingMock = true;
}

// ==========================================
// LOCAL STORAGE MOCK DATABASE IMPLEMENTATION
// ==========================================
const LOCAL_STORAGE_KEY = 'mr_teleconsult_annotations';
const mockListeners = new Set();

const initialMockData = [
  {
    interaction_id: "ticket-1",
    patientId: "John Doe",
    mesh_reference: "anatomy_mesh.fbx",
    componentId: "Top_Segment",
    coordinates: { x: 0, y: 0.6, z: 0 },
    noteText: "Doctor, there is a sharp pain in this upper segment when I lean forward. Is this the disk bulge we discussed?",
    audioUrl: MOCK_AUDIO_BASE64,
    doctorReply: "",
    doctorAudioUrl: "",
    timestamp: new Date(Date.now() - 3600000 * 3).toISOString(), // 3 hours ago
    status: "pending"
  },
  {
    interaction_id: "ticket-2",
    patientId: "Sarah Smith",
    mesh_reference: "anatomy_mesh.fbx",
    componentId: "Middle_Segment",
    coordinates: { x: 0.4, y: 0, z: 0.4 },
    noteText: "I'm feeling numbness radiating down my left leg, starting around this middle area. It gets worse after sitting for 20 minutes.",
    audioUrl: "",
    doctorReply: "",
    doctorAudioUrl: "",
    timestamp: new Date(Date.now() - 3600000 * 1.5).toISOString(), // 1.5 hours ago
    status: "pending"
  },
  {
    interaction_id: "ticket-3",
    patientId: "Michael Miller",
    mesh_reference: "anatomy_mesh.fbx",
    componentId: "Bottom_Segment",
    coordinates: { x: -0.3, y: -0.6, z: 0.3 },
    noteText: "Stiffness in the lower spine is gone, but I feel a dull ache after sitting for 30 minutes. Should I wear the brace?",
    audioUrl: MOCK_AUDIO_BASE64,
    doctorReply: "Yes Michael, please continue to wear the lumbar brace when sitting for more than 20 minutes to stabilize the lower vertebrae.",
    doctorAudioUrl: "",
    timestamp: new Date(Date.now() - 3600000 * 8).toISOString(), // 8 hours ago
    status: "answered"
  }
];

// Initialize local storage if empty
const getStoredData = () => {
  const data = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (!data) {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initialMockData));
    return initialMockData;
  }
  try {
    return JSON.parse(data);
  } catch (e) {
    return initialMockData;
  }
};

const saveStoredData = (data) => {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  // Notify listeners
  mockListeners.forEach(listener => listener(data));
};

// Mock Functions matching Firebase Signature
const mockFirestore = {
  collection: (path) => ({ path }),
  doc: (path, id) => ({ path, id }),
  
  onSnapshot: (ref, callback) => {
    // Immediate invoke
    const currentData = getStoredData();
    const docs = currentData.map(docData => ({
      id: docData.interaction_id,
      data: () => docData
    }));
    callback({ docs });
    
    // Add to active listeners
    const listener = (newData) => {
      const docs = newData.map(docData => ({
        id: docData.interaction_id,
        data: () => docData
      }));
      callback({ docs });
    };
    mockListeners.add(listener);
    
    // Unsubscribe function
    return () => {
      mockListeners.delete(listener);
    };
  },
  
  addDoc: async (colRef, data) => {
    const currentData = getStoredData();
    const newDoc = {
      interaction_id: Math.random().toString(36).substr(2, 9),
      mesh_reference: "anatomy_mesh.fbx",
      coordinates: { x: 0, y: 0, z: 0 },
      audioUrl: "",
      doctorReply: "",
      doctorAudioUrl: "",
      timestamp: new Date().toISOString(),
      status: "pending",
      ...data
    };
    currentData.push(newDoc);
    saveStoredData(currentData);
    return { id: newDoc.interaction_id };
  },
  
  updateDoc: async (docRef, updateFields) => {
    const currentData = getStoredData();
    const docId = docRef.id;
    const index = currentData.findIndex(d => d.interaction_id === docId);
    if (index !== -1) {
      currentData[index] = { ...currentData[index], ...updateFields };
      saveStoredData(currentData);
    }
  }
};

// Export active interface based on mode
export const db = usingMock ? null : firestoreDb;
export const storage = usingMock ? null : firestorage;
export const isMock = usingMock;

// Unified Wrapper Functions for simplicity and resilience
export const subscribeToAnnotations = (callback) => {
  if (usingMock) {
    return mockFirestore.onSnapshot(null, callback);
  } else {
    const colRef = collection(firestoreDb, 'annotations');
    return onSnapshot(colRef, callback);
  }
};

export const updateAnnotation = async (id, fields) => {
  if (usingMock) {
    const docRef = mockFirestore.doc('annotations', id);
    return mockFirestore.updateDoc(docRef, fields);
  } else {
    const docRef = doc(firestoreDb, 'annotations', id);
    return updateDoc(docRef, fields);
  }
};

export const createAnnotation = async (data) => {
  if (usingMock) {
    return mockFirestore.addDoc(null, data);
  } else {
    const colRef = collection(firestoreDb, 'annotations');
    return addDoc(colRef, {
      ...data,
      timestamp: new Date().toISOString()
    });
  }
};

export const uploadAudioClip = async (blob, patientOrDoctor = 'doctor') => {
  if (usingMock) {
    // In mock, convert file to temporary URL or standard Blob URL
    // Native Blob URLs remain valid for the current document session
    const blobUrl = URL.createObjectURL(blob);
    return blobUrl;
  } else {
    const fileName = `${patientOrDoctor}_replies/${Date.now()}.webm`;
    const storageRef = ref(firestorage, fileName);
    await uploadBytes(storageRef, blob);
    return getDownloadURL(storageRef);
  }
};
