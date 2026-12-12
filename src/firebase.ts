import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  getDocs,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  AuthUser,
  CaseItem,
  FamilyAssessmentRecord,
  ReferralRequest,
  SavedGuidanceItem,
} from './types';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
// CRITICAL: Pass firestoreDatabaseId explicitly for named Enterprise Firestore database
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connection on boot per Firebase integration standard
export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeFirebaseAuth(cb: (user: FirebaseUser | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogleFirebase(): Promise<{ user: FirebaseUser; idToken: string }> {
  const cred = await signInWithPopup(auth, googleProvider);
  const idToken = await cred.user.getIdToken();
  return { user: cred.user, idToken };
}

export async function signInWithEmailFirebase(
  email: string,
  password: string
): Promise<{ user: FirebaseUser; idToken: string }> {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const idToken = await cred.user.getIdToken();
  return { user: cred.user, idToken };
}

export async function signUpWithEmailFirebase(
  email: string,
  password: string
): Promise<{ user: FirebaseUser; idToken: string }> {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const idToken = await cred.user.getIdToken();
  return { user: cred.user, idToken };
}

export async function sendResetEmailFirebase(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export async function signOutFirebase(): Promise<void> {
  if (auth.currentUser) {
    await firebaseSignOut(auth);
  }
}

export async function syncUserProfileToFirestore(profile: AuthUser): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) return;
  const now = new Date().toISOString();
  const userRef = doc(db, 'users', fbUser.uid);
  try {
    const snap = await getDocFromServer(userRef).catch(() => null);
    if (snap && snap.exists()) {
      await setDoc(
        userRef,
        {
          username: profile.username,
          fullName: profile.fullName || '',
          phone: profile.phone || '',
          district: profile.district || '',
          town: profile.town || '',
          village: profile.village || '',
          preferredLanguage: profile.preferredLanguage || 'English',
          updatedAt: now,
        },
        { merge: true }
      );
      return;
    }
    await setDoc(
      userRef,
      {
        uid: fbUser.uid,
        username: profile.username,
        fullName: profile.fullName || '',
        email: profile.email || fbUser.email || '',
        phone: profile.phone || '',
        phoneVerified: Boolean(profile.phoneVerified),
        district: profile.district || '',
        town: profile.town || '',
        village: profile.village || '',
        preferredLanguage: profile.preferredLanguage || 'English',
        role: 'general_user',
        authProvider: profile.authProvider || 'google',
        createdAt: profile.createdAt || now,
        updatedAt: now,
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Firestore profile mirror skipped:', err);
  }
}

export async function syncGuidanceToFirestore(item: SavedGuidanceItem): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) return;
  try {
    await setDoc(doc(db, 'users', fbUser.uid, 'savedGuidance', item.id), {
      id: item.id,
      userId: fbUser.uid,
      title: item.title.slice(0, 200),
      topicKey: item.topicKey.slice(0, 80),
      summary: item.summary.slice(0, 12000),
      language: item.language.slice(0, 40),
      createdAt: item.createdAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}/savedGuidance/${item.id}`);
  }
}

export async function syncAssessmentToFirestore(item: FamilyAssessmentRecord): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) return;
  try {
    await setDoc(doc(db, 'users', fbUser.uid, 'familyAssessments', item.id), {
      id: item.id,
      userId: fbUser.uid,
      dependentChildren: item.dependentChildren,
      childrenAgeRanges: item.childrenAgeRanges.slice(0, 200),
      primaryEarnerUnavailable: item.primaryEarnerUnavailable,
      lostPrimaryIncome: item.lostPrimaryIncome,
      district: item.district.slice(0, 80),
      urgentNeedsSummary: (item.optionalNotes || '').slice(0, 2000),
      createdAt: item.createdAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}/familyAssessments/${item.id}`);
  }
}

export async function deleteAssessmentFromFirestore(assessmentId: string): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) return;
  try {
    await deleteDoc(doc(db, 'users', fbUser.uid, 'familyAssessments', assessmentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${fbUser.uid}/familyAssessments/${assessmentId}`);
  }
}

export async function syncCaseToFirestore(item: CaseItem): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) return;
  try {
    await setDoc(doc(db, 'cases', item.id), {
      id: item.id,
      userId: fbUser.uid,
      caseNumber: item.caseNumber,
      disputeType: item.disputeType,
      place: item.place.slice(0, 200),
      councilLevel: item.councilLevel,
      status: item.status,
      createdAt: item.createdAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cases/${item.id}`);
  }
}

export async function syncReferralToFirestore(item: ReferralRequest): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) return;
  try {
    await setDoc(doc(db, 'referrals', item.id), {
      id: item.id,
      userId: fbUser.uid,
      providerId: item.providerId,
      providerName: item.providerName.slice(0, 160),
      specialty: item.specialty.slice(0, 80),
      summary: item.summary.slice(0, 2000),
      status: item.status,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `referrals/${item.id}`);
  }
}

export async function loadUserFirestoreCases(): Promise<CaseItem[]> {
  const fbUser = auth.currentUser;
  if (!fbUser) return [];
  try {
    const q = query(collection(db, 'cases'), where('userId', '==', fbUser.uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CaseItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'cases');
  }
}
