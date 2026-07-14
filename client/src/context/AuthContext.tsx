import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import type { User, ConfirmationResult } from "firebase/auth";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  signInWithPopup,
  signInWithRedirect,
  signInWithPhoneNumber,
  onIdTokenChanged,
  // sendEmailVerification, // temporarily disabled
  updateProfile,
  RecaptchaVerifier,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  FacebookAuthProvider,
} from "firebase/auth";
import {
  auth as firebaseAuth,
  googleProvider,
  facebookProvider,
  setupRecaptcha,
} from "../config/firebase";

const auth = firebaseAuth;
import { apiService } from "../services/api";

// Guest design storage helpers
const GUEST_DESIGNS_STORAGE_PREFIX = "guest_designs";

interface GuestDesign {
  id: string;
  name: string;
  productId: number | null;
  payload: Record<string, unknown>;
  previewUrl: string;
  thumbnailUrl: string;
  createdAt: string;
}

const getAllGuestDesignsFromStorage = (): Array<{ productId: number; designs: GuestDesign[] }> => {
  const results: Array<{ productId: number; designs: GuestDesign[] }> = [];
  const prefix = `${GUEST_DESIGNS_STORAGE_PREFIX}:`;

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        const productId = Number(key.replace(prefix, ""));
        if (Number.isFinite(productId)) {
          const designs = JSON.parse(localStorage.getItem(key) || "[]") as GuestDesign[];
          results.push({ productId, designs });
        }
      }
    }
  } catch (error) {
    console.error("Failed to load guest designs from localStorage:", error);
  }

  return results;
};

const clearGuestDesignsFromStorage = (): void => {
  const prefix = `${GUEST_DESIGNS_STORAGE_PREFIX}:`;

  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach((key) => localStorage.removeItem(key));
  } catch (error) {
    console.error("Failed to clear guest designs from localStorage:", error);
  }
};

const mergeGuestDesignsToBackend = async (): Promise<void> => {
  const guestDesignsData = getAllGuestDesignsFromStorage();

  if (guestDesignsData.length === 0) {
    return;
  }

  try {
    for (const { productId, designs } of guestDesignsData) {
      for (const design of designs) {
        try {
          await apiService.designs.create({
            name: design.name,
            description: "",
            product: productId,
            design_payload: design.payload,
            preview_url: design.previewUrl,
            thumbnail_url: design.thumbnailUrl,
            is_draft: true,
            is_public: false,
          });
        } catch (error) {
          console.error("Failed to merge guest design:", error);
        }
      }
    }

    // Clear localStorage after successful merge
    clearGuestDesignsFromStorage();
  } catch (error) {
    console.error("Failed to merge guest designs to backend:", error);
  }
};

// Types
interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  phoneNumber: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providerId: string;
  isAdmin: boolean;
  // False while the backend profile sync hasn't produced a definitive
  // admin status (in-flight or failed) — redirect logic that separates
  // staff from customers must wait for this to become true.
  adminStatusResolved: boolean;
  mustChangePassword: boolean;
}

interface SyncUserResponse {
  user: {
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    is_admin: boolean;
  };
  created: boolean;
  is_admin: boolean;
  must_change_password?: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  // Email auth
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string,
    phoneNumber?: string,
  ) => Promise<void>;
  // Phone auth
  sendPhoneVerification: (phoneNumber: string) => Promise<void>;
  verifyPhoneCode: (code: string) => Promise<void>;
  // OAuth providers
  signInWithGoogle: () => Promise<void>;
  signInWithFacebook: () => Promise<void>;
  // Other auth methods
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  clearError: () => void;
  // Session management
  setAuthPersistence: (rememberMe: boolean) => Promise<void>;
  // Phone verification state
  mustChangePassword: boolean;
  acknowledgePwChange: () => Promise<void>;
  isPhoneVerificationSent: boolean;
  phoneVerificationLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Firebase error interface
interface FirebaseError {
  name: string;
  code: string;
  message: string;
}

// Type guard for Firebase errors
const isFirebaseError = (error: unknown): error is FirebaseError => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as FirebaseError).code === "string"
  );
};

// Helper to convert Firebase User to AuthUser
const formatUser = (
  user: User,
  isAdmin: boolean = false,
  mustChangePassword: boolean = false,
  adminStatusResolved: boolean = false,
): AuthUser => ({
  uid: user.uid,
  email: user.email,
  displayName: user.displayName,
  phoneNumber: user.phoneNumber,
  photoURL: user.photoURL,
  emailVerified: user.emailVerified,
  providerId: user.providerData[0]?.providerId || "unknown",
  isAdmin,
  adminStatusResolved,
  mustChangePassword,
});

// Email verification gate — temporarily disabled
// const isUnverifiedPasswordUser = (user: User): boolean => {
//   const hasPasswordProvider = user.providerData.some(
//     (provider) => provider.providerId === "password",
//   );
//   return hasPasswordProvider && !user.emailVerified;
// };

// Track synced users OUTSIDE component to survive React StrictMode double-mounting
const syncedUsers = new Set<string>();
const syncedAdminStatus = new Map<string, boolean>();
const syncedMustChangePw = new Map<string, boolean>();
const syncedEmailByUid = new Map<string, string>();
const syncPromiseByUid = new Map<string, Promise<UserSyncStatus>>();

interface UserSyncStatus {
  isAdmin: boolean;
  mustChangePw: boolean;
  resolved: boolean;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmationResult, setConfirmationResult] =
    useState<ConfirmationResult | null>(null);
  const [recaptchaVerifier, setRecaptchaVerifier] =
    useState<RecaptchaVerifier | null>(null);
  const [isPhoneVerificationSent, setIsPhoneVerificationSent] = useState(false);
  const [phoneVerificationLoading, setPhoneVerificationLoading] =
    useState(false);

  // Sync user profile with backend (uses module-level tracking to handle StrictMode)
  const syncUserWithBackend = useCallback(
    async (firebaseUser: User): Promise<UserSyncStatus> => {
      const currentEmail = (firebaseUser.email || "").toLowerCase();

      if (
        syncedUsers.has(firebaseUser.uid) &&
        syncedEmailByUid.get(firebaseUser.uid) === currentEmail
      ) {
        // Already synced, reuse cached values.
        return {
          isAdmin: syncedAdminStatus.get(firebaseUser.uid) || false,
          mustChangePw: syncedMustChangePw.get(firebaseUser.uid) || false,
          resolved: true,
        };
      }

      // onIdTokenChanged fires multiple times during a single login (auth
      // state change + token refresh + StrictMode remount). Share one
      // in-flight sync so every caller gets the real backend result —
      // returning a fabricated non-admin status here caused staff logins
      // to be misrouted to the customer landing page.
      const inFlight = syncPromiseByUid.get(firebaseUser.uid);
      if (inFlight) {
        return inFlight;
      }

      const syncPromise = (async (): Promise<UserSyncStatus> => {
        try {
          const idToken = await firebaseUser.getIdToken();
          const response =
            (await apiService.syncUserProfile(idToken)) as SyncUserResponse;
          syncedUsers.add(firebaseUser.uid);
          syncedEmailByUid.set(firebaseUser.uid, currentEmail);
          const isAdmin = response.is_admin || false;
          const mustChangePw = response.must_change_password || false;
          syncedAdminStatus.set(firebaseUser.uid, isAdmin);
          syncedMustChangePw.set(firebaseUser.uid, mustChangePw);
          return { isAdmin, mustChangePw, resolved: true };
        } catch (err: unknown) {
          console.error("Failed to sync user with backend:", err);
          // Fall back to the last known status; only treat it as
          // definitive if this user completed a sync before.
          return {
            isAdmin: syncedAdminStatus.get(firebaseUser.uid) || false,
            mustChangePw: syncedMustChangePw.get(firebaseUser.uid) || false,
            resolved: syncedUsers.has(firebaseUser.uid),
          };
        } finally {
          syncPromiseByUid.delete(firebaseUser.uid);
        }
      })();

      syncPromiseByUid.set(firebaseUser.uid, syncPromise);
      return syncPromise;
    },
    [],
  );

  // Listen for auth state and token changes
  useEffect(() => {
    if (!auth) {
      setLoading(false);
      setUser(null);
      return;
    }

    // Use onIdTokenChanged to capture token refreshes
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const { isAdmin, mustChangePw, resolved } =
          await syncUserWithBackend(firebaseUser);
        setUser(formatUser(firebaseUser, isAdmin, mustChangePw, resolved));
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    // Multi-tab sync using BroadcastChannel
    const channel = new BroadcastChannel("auth_channel");

    channel.onmessage = (event) => {
      if (event.data.type === "LOGOUT") {
        // While the admin preview iframe is open, the iframe runs its own
        // copy of the app and may broadcast a LOGOUT (e.g. session timeout
        // because the user isn't interacting with the iframe). Ignore it
        // so the parent admin session stays logged in.
        const isAdminPreviewActive =
          typeof window !== "undefined" &&
          window.localStorage?.getItem("__kst_admin_preview_active") === "1";
        if (isAdminPreviewActive) {
          return;
        }
        // Logout in this tab when another tab logs out
        firebaseSignOut(auth!);
      } else if (event.data.type === "LOGIN") {
        // Force token refresh when another tab logs in
        auth!.currentUser?.getIdToken(true);
      }
    };

    return () => {
      unsubscribe();
      channel.close();
    };
  }, [syncUserWithBackend]);

  const requireAuth = () => {
    if (!auth || !googleProvider) throw new Error("Firebase is not configured. Set up your .env file.");
  };

  const requireFacebookAuth = () => {
    if (!auth || !facebookProvider) throw new Error("Firebase is not configured. Set up your .env file.");
  };

  // Email Sign In
  const signInWithEmail = async (email: string, password: string) => {
    try {
      requireAuth();
      setError(null);
      setLoading(true);
      const result = await signInWithEmailAndPassword(auth!, email, password);
      await result.user.reload();

      // Merge guest designs to backend after successful login
      await mergeGuestDesignsToBackend();

      // Email verification gate — temporarily disabled
      // if (isUnverifiedPasswordUser(result.user)) {
      //   await sendEmailVerification(result.user);
      //   await firebaseSignOut(auth);
      //   syncedUsers.delete(result.user.uid);
      //   syncedEmailByUid.delete(result.user.uid);
      //   throw new Error(
      //     "Please verify your email before logging in. We sent a new verification link to your inbox.",
      //   );
      // }
    } catch (err: unknown) {
      const errorMessage = isFirebaseError(err)
        ? getFirebaseErrorMessage(err.code)
        : err instanceof Error
          ? err.message
          : "An error occurred. Please try again.";
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Email Sign Up
  const signUpWithEmail = async (
    email: string,
    password: string,
    displayName: string,
    phoneNumber?: string,
  ) => {
    try {
      requireAuth();
      setError(null);
      setLoading(true);
      const result = await createUserWithEmailAndPassword(
        auth!,
        email,
        password,
      );
      // Update display name
      await updateProfile(result.user, { displayName });

      // Merge guest designs to backend after successful signup
      await mergeGuestDesignsToBackend();

      // Persist primary phone number in backend profile during signup.
      // Must sync first so the backend creates the user record before we patch it.
      const normalizedPhone = (phoneNumber || "").trim();
      if (normalizedPhone) {
        try {
          await apiService.updateUserProfile({ phone_number: normalizedPhone });
        } catch {
          // Non-fatal: backend sync may not have run yet; phone can be updated later.
        }
      }

      // Email verification — temporarily disabled
      // await sendEmailVerification(result.user);
      await firebaseSignOut(auth!);
      syncedUsers.delete(result.user.uid);
      syncedEmailByUid.delete(result.user.uid);
      setUser(null);
    } catch (err: unknown) {
      const errorMessage = isFirebaseError(err)
        ? getFirebaseErrorMessage(err.code)
        : err instanceof Error
          ? err.message
          : "An error occurred. Please try again.";
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Phone verification - Step 1: Send code
  const sendPhoneVerification = async (phoneNumber: string) => {
    try {
      requireAuth();
      setError(null);
      setPhoneVerificationLoading(true);
      setIsPhoneVerificationSent(false);

      // Initialize reCAPTCHA if not already done
      let verifier = recaptchaVerifier;
      if (!verifier) {
        verifier = setupRecaptcha("recaptcha-container");
        setRecaptchaVerifier(verifier);
      }

      const result = await signInWithPhoneNumber(auth!, phoneNumber, verifier);
      setConfirmationResult(result);
      setIsPhoneVerificationSent(true);
    } catch (err: unknown) {
      const errorCode = isFirebaseError(err) ? err.code : "unknown";
      const errorMessage =
        errorCode === "auth/operation-not-allowed"
          ? "Phone sign-up is currently unavailable. Please use email or Google to create an account."
          : getFirebaseErrorMessage(errorCode);
      setError(errorMessage);
      // Reset reCAPTCHA on error
      if (recaptchaVerifier) {
        recaptchaVerifier.clear();
        setRecaptchaVerifier(null);
      }
      throw new Error(errorMessage);
    } finally {
      setPhoneVerificationLoading(false);
    }
  };

  // Phone verification - Step 2: Verify code
  const verifyPhoneCode = async (code: string) => {
    try {
      setError(null);
      setLoading(true);

      if (!confirmationResult) {
        throw new Error("No verification code was sent");
      }

      await confirmationResult.confirm(code);
      setIsPhoneVerificationSent(false);
      setConfirmationResult(null);
    } catch (err: unknown) {
      const errorCode = isFirebaseError(err) ? err.code : "unknown";
      const errorMessage = getFirebaseErrorMessage(errorCode);
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Google Sign In
  const signInWithGoogle = async () => {
    try {
      requireAuth();
      setError(null);
      setLoading(true);
      const result = await signInWithPopup(auth!, googleProvider!);

      // Merge guest designs to backend after successful login
      await mergeGuestDesignsToBackend();

      // Guard against stale Google-link scenarios after account email changes.
      // If the Google provider identity email no longer matches the Firebase
      // account email, force logout to prevent unintended account access.
      const googleIdentityEmail = (
        result.user.providerData.find(
          (provider) => provider.providerId === "google.com",
        )?.email || ""
      ).toLowerCase();
      const firebaseAccountEmail = (result.user.email || "").toLowerCase();

      if (
        googleIdentityEmail &&
        firebaseAccountEmail &&
        googleIdentityEmail !== firebaseAccountEmail
      ) {
        await firebaseSignOut(auth!);
        syncedUsers.delete(result.user.uid);
        syncedAdminStatus.delete(result.user.uid);
        syncedEmailByUid.delete(result.user.uid);
        throw new Error(
          "This Google account is no longer linked to the current profile. Please log in using your updated account email.",
        );
      }
    } catch (err: unknown) {
      const errorCode = isFirebaseError(err) ? err.code : "unknown";
      const errorMessage = getFirebaseErrorMessage(errorCode);
      const fallbackMessage =
        err instanceof Error && err.message
          ? err.message
          : errorMessage;
      setError(fallbackMessage);
      throw new Error(fallbackMessage);
    } finally {
      setLoading(false);
    }
  };

  // Facebook Sign In
  const signInWithFacebook = async () => {
    try {
      requireFacebookAuth();
      setError(null);
      setLoading(true);
      await signInWithPopup(auth!, facebookProvider!);

      // Merge guest designs to backend after successful login
      await mergeGuestDesignsToBackend();
    } catch (err: unknown) {
      const errorCode = isFirebaseError(err) ? err.code : "unknown";

      if (errorCode === "auth/popup-blocked") {
        await signInWithRedirect(auth!, facebookProvider!);
        return;
      }

      if (errorCode === "auth/account-exists-with-different-credential") {
        const pendingCredential = isFirebaseError(err)
          ? FacebookAuthProvider.credentialFromError(err)
          : null;
        const email =
          typeof err === "object" &&
          err !== null &&
          "customData" in err &&
          typeof (err as { customData?: { email?: string } }).customData?.email ===
            "string"
            ? (err as { customData?: { email?: string } }).customData?.email || ""
            : "";

        if (email && pendingCredential) {
          const existingMethods = await fetchSignInMethodsForEmail(auth!, email);

          if (existingMethods.includes("google.com")) {
            const googleResult = await signInWithPopup(auth!, googleProvider!);
            await linkWithCredential(googleResult.user, pendingCredential);
            return;
          }

          if (existingMethods.includes("password")) {
            throw new Error(
              "This email already uses password sign-in. Log in with email/password first, then connect Facebook.",
            );
          }
        }
      }

      const errorMessage = getFirebaseErrorMessage(errorCode);
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Set auth persistence (Remember Me)
  const setAuthPersistence = async (rememberMe: boolean) => {
    try {
      requireAuth();
      const persistence = rememberMe
        ? browserLocalPersistence
        : browserSessionPersistence;
      await setPersistence(auth!, persistence);
    } catch (err: unknown) {
      const errorCode = isFirebaseError(err) ? err.code : "unknown";
      const errorMessage = getFirebaseErrorMessage(errorCode);
      setError(err instanceof Error ? err.message : errorMessage);
      throw err instanceof Error ? err : new Error(errorMessage);
    }
  };

  // Sign Out
  const signOut = async () => {
    try {
      requireAuth();
      // Broadcast logout to other tabs
      const channel = new BroadcastChannel("auth_channel");
      channel.postMessage({ type: "LOGOUT" });
      channel.close();

      await firebaseSignOut(auth!);
      setUser(null);
      // Clear synced users so they can re-sync on next login
      syncedUsers.clear();
      syncedEmailByUid.clear();
    } catch (err: unknown) {
      const errorCode = isFirebaseError(err) ? err.code : "unknown";
      const errorMessage = getFirebaseErrorMessage(errorCode);
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  // Reset Password — uses backend to send a branded email via Firebase Admin SDK
  const resetPassword = async (email: string) => {
    try {
      setError(null);
      await apiService.sendPasswordResetEmail(email);
    } catch (err: unknown) {
      // Prefer the error message from the backend response body
      const axiosError = err as { response?: { data?: { error?: string } } };
      const backendMessage = axiosError?.response?.data?.error;
      const errorMessage =
        backendMessage ||
        (isFirebaseError(err) ? getFirebaseErrorMessage(err.code) : "An error occurred. Please try again.");
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const clearError = () => setError(null);

  const acknowledgePwChange = useCallback(async () => {
    try {
      await apiService.acknowledgePasswordChange();
    } catch {
      // Ignore — best-effort
    }
    // Clear locally regardless
    if (user) {
      syncedMustChangePw.set(user.uid, false);
      setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
    }
  }, [user]);

  const value: AuthContextType = {
    user,
    loading,
    error,
    signInWithEmail,
    signUpWithEmail,
    sendPhoneVerification,
    verifyPhoneCode,
    signInWithGoogle,
    signInWithFacebook,
    signOut,
    resetPassword,
    setAuthPersistence,
    clearError,
    mustChangePassword: user?.mustChangePassword ?? false,
    acknowledgePwChange,
    isPhoneVerificationSent,
    phoneVerificationLoading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// Custom hook to use auth context
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

// Helper function to get user-friendly error messages
function getFirebaseErrorMessage(errorCode: string): string {
  switch (errorCode) {
    // Email/Password errors
    case "auth/email-already-in-use":
      return "This email is already registered. Please log in instead.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/operation-not-allowed":
      return "This sign-in method is not enabled.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    case "auth/user-not-found":
      return "No account found with this email.";
    case "auth/wrong-password":
      return "Incorrect password. Please try again.";
    case "auth/invalid-credential":
      return "Invalid email or password. Please try again.";

    // Phone auth errors
    case "auth/invalid-phone-number":
      return "Please enter a valid phone number with country code.";
    case "auth/missing-phone-number":
      return "Please enter a phone number.";
    case "auth/quota-exceeded":
      return "Too many attempts. Please try again later.";
    case "auth/invalid-verification-code":
      return "Invalid verification code. Please try again.";
    case "auth/code-expired":
      return "Verification code has expired. Please request a new one.";

    // OAuth errors
    case "auth/popup-closed-by-user":
      return "Sign-in was cancelled. Please try again.";
    case "auth/popup-blocked":
      return "Sign-in popup was blocked. Please allow popups and try again.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email using a different sign-in method.";
    case "auth/cancelled-popup-request":
      return "Only one popup request is allowed at a time.";

    // General errors
    case "auth/network-request-failed":
      return "Network error. Please check your connection.";
    case "auth/too-many-requests":
      return "Too many failed attempts. Please try again later.";
    case "auth/internal-error":
      return "An internal error occurred. Please try again.";

    default:
      return "An error occurred. Please try again.";
  }
}
