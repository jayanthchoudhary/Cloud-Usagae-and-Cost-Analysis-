import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { BillingRecord, CloudResource } from '../types/cloud.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const logOut = () => signOut(auth);

function sanitizeDocId(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'doc_item';
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Cloud Analyst').slice(0, 120);
    const email = (user.email || 'user@example.com').slice(0, 254);

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        email,
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserCloudData(uid: string): Promise<{
  resources: Array<{
    firestoreId: string;
    resourceCode: string;
    serviceId: number;
    name: string;
    region: string;
    instanceTier: string;
    usageHours: number;
    utilizationPct: number;
    monthlyCost: number;
    status: string;
  }>;
  billing: Array<{
    firestoreId: string;
    resourceCode: string;
    serviceId: number;
    billingDate: string;
    usageHours: number;
    costAmount: number;
  }>;
}> {
  let resourceDocs;
  try {
    const resQuery = query(collection(db, 'cloudResources'), where('ownerId', '==', uid), limit(100));
    resourceDocs = await getDocs(resQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cloudResources');
  }

  let billingDocs;
  try {
    const billQuery = query(collection(db, 'cloudBilling'), where('ownerId', '==', uid), limit(200));
    billingDocs = await getDocs(billQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cloudBilling');
  }

  const resources = resourceDocs.docs.map((d) => {
    const data = d.data();
    return {
      firestoreId: d.id,
      resourceCode: String(data.resourceCode),
      serviceId: Number(data.serviceId),
      name: String(data.name),
      region: String(data.region),
      instanceTier: String(data.instanceTier),
      usageHours: Number(data.usageHours),
      utilizationPct: Number(data.utilizationPct),
      monthlyCost: Number(data.monthlyCost),
      status: String(data.status),
    };
  });

  const billing = billingDocs.docs.map((d) => {
    const data = d.data();
    return {
      firestoreId: d.id,
      resourceCode: String(data.resourceCode),
      serviceId: Number(data.serviceId),
      billingDate: String(data.billingDate),
      usageHours: Number(data.usageHours),
      costAmount: Number(data.costAmount),
    };
  });

  return { resources, billing };
}

export async function saveResourceToFirestore(
  uid: string,
  resource: CloudResource,
  billingDate: string,
): Promise<string> {
  const resDocId = sanitizeDocId(`${uid.slice(0, 12)}_${resource.resourceCode}`);
  const billDocId = sanitizeDocId(`bill_${resDocId}_${billingDate}`);

  try {
    const batch = writeBatch(db);
    const resRef = doc(db, 'cloudResources', resDocId);
    const billRef = doc(db, 'cloudBilling', billDocId);

    batch.set(resRef, {
      ownerId: uid,
      resourceCode: resource.resourceCode.slice(0, 64),
      serviceId: Math.round(resource.serviceId),
      serviceName: resource.serviceName,
      name: resource.name.slice(0, 100),
      region: resource.region.slice(0, 40),
      instanceTier: resource.instanceTier.slice(0, 40),
      usageHours: Number(resource.usageHours),
      utilizationPct: Number(resource.utilizationPct),
      monthlyCost: Number(resource.monthlyCost),
      status: resource.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(billRef, {
      ownerId: uid,
      resourceId: resDocId,
      resourceCode: resource.resourceCode.slice(0, 64),
      serviceId: Math.round(resource.serviceId),
      serviceName: resource.serviceName,
      billingDate: billingDate.slice(0, 10),
      usageHours: Number(resource.usageHours),
      costAmount: Number(resource.monthlyCost),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return resDocId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `cloudResources/${resDocId}`);
  }
}

export async function updateResourceInFirestore(uid: string, resource: CloudResource): Promise<void> {
  const resDocId = resource.firestoreId || sanitizeDocId(`${uid.slice(0, 12)}_${resource.resourceCode}`);
  const path = `cloudResources/${resDocId}`;
  try {
    const ref = doc(db, 'cloudResources', resDocId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      resourceCode: resource.resourceCode.slice(0, 64),
      serviceId: Math.round(resource.serviceId),
      serviceName: resource.serviceName,
      name: resource.name.slice(0, 100),
      region: resource.region.slice(0, 40),
      instanceTier: resource.instanceTier.slice(0, 40),
      usageHours: Number(resource.usageHours),
      utilizationPct: Number(resource.utilizationPct),
      monthlyCost: Number(resource.monthlyCost),
      status: resource.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteResourceFromFirestore(uid: string, resource: CloudResource): Promise<void> {
  const resDocId = resource.firestoreId || sanitizeDocId(`${uid.slice(0, 12)}_${resource.resourceCode}`);
  const path = `cloudResources/${resDocId}`;
  try {
    const ref = doc(db, 'cloudResources', resDocId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkspaceSnapshotToFirestore(
  uid: string,
  resources: CloudResource[],
  billing: BillingRecord[],
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const codeToDocId = new Map<string, string>();

    for (const r of resources) {
      const resDocId = sanitizeDocId(`${uid.slice(0, 12)}_${r.resourceCode}`);
      codeToDocId.set(r.resourceCode, resDocId);
      const resRef = doc(db, 'cloudResources', resDocId);
      batch.set(resRef, {
        ownerId: uid,
        resourceCode: r.resourceCode.slice(0, 64),
        serviceId: Math.round(r.serviceId),
        serviceName: r.serviceName,
        name: r.name.slice(0, 100),
        region: r.region.slice(0, 40),
        instanceTier: r.instanceTier.slice(0, 40),
        usageHours: Number(r.usageHours),
        utilizationPct: Number(r.utilizationPct),
        monthlyCost: Number(r.monthlyCost),
        status: r.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const b of billing.slice(0, 60)) {
      const parentDocId = codeToDocId.get(b.resource_code);
      if (!parentDocId) continue;
      const billDocId = sanitizeDocId(`bill_${uid.slice(0, 8)}_${b.billing_id}_${b.billing_date}`);
      const billRef = doc(db, 'cloudBilling', billDocId);
      batch.set(billRef, {
        ownerId: uid,
        resourceId: parentDocId,
        resourceCode: b.resource_code.slice(0, 64),
        serviceId: Math.round(b.service_id),
        serviceName: b.service_name,
        billingDate: b.billing_date.slice(0, 10),
        usageHours: Number(b.usage_hours),
        costAmount: Number(b.cost_amount),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'cloudResources');
  }
}
