import { get, set } from 'idb-keyval';
import type { ScanDocument } from '../types';

const STORAGE_KEY = 'snapscan_ai_documents_v1';

export async function loadSavedDocuments(): Promise<ScanDocument[]> {
  try {
    const docs = await get<ScanDocument[]>(STORAGE_KEY);
    if (Array.isArray(docs)) {
      return docs.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return [];
  } catch (err) {
    console.warn('IndexedDB unavailable, falling back to memory', err);
    return [];
  }
}

export async function saveAllDocuments(docs: ScanDocument[]): Promise<void> {
  try {
    await set(STORAGE_KEY, docs);
  } catch (err) {
    console.warn('Failed to persist documents to IndexedDB', err);
  }
}
