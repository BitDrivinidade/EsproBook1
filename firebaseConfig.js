// firebaseConfig.js
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
// Import the functions you need from the SDKs you need

const firebaseConfig = {
  apiKey: "AIzaSyCLps5ZHjTRV5VPBwgUCRfBLu-Wen0q6HM",
  authDomain: "todolist-c18d1.firebaseapp.com",
  projectId: "todolist-c18d1",
  storageBucket: "todolist-c18d1.firebasestorage.app",
  messagingSenderId: "569156013170",
  appId: "1:569156013170:web:6879e8e59cad998d7586eb"
};

// Initialize Firebase

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);