import { initializeApp } from "firebase/app";
import {
  getAuth,
  browserLocalPersistence,
  setPersistence,
  GoogleAuthProvider,
  FacebookAuthProvider,
  RecaptchaVerifier,
} from "firebase/auth";

// Firebase configuration
const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    "AIzaSyB04GaRqMBU3Q7PPjfgnzm3lcwPefddmUA",
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    "kst-merchandising.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "kst-merchandising",
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    "kst-merchandising.firebasestorage.app",
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "130824547203",
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    "1:130824547203:web:35bdaf8d98c6e039de64b6",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-612KR1WRLT",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase Auth with local persistence
export const auth = getAuth(app);

// Set persistence to local (persists across browser sessions)
setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.error("Error setting auth persistence:", error);
});

// OAuth Providers
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope("email");
googleProvider.addScope("profile");

export const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope("email");
facebookProvider.addScope("public_profile");

// reCAPTCHA verifier for phone authentication
// Using invisible reCAPTCHA for better UX
export const setupRecaptcha = (containerId: string): RecaptchaVerifier => {
  const recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
    size: "invisible",
    callback: () => {
      // reCAPTCHA solved - will proceed with phone auth
      console.log("reCAPTCHA verified");
    },
    "expired-callback": () => {
      // Response expired - ask user to solve reCAPTCHA again
      console.log("reCAPTCHA expired");
    },
  });
  return recaptchaVerifier;
};

export default app;
