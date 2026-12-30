import { type FormSnapshot, type SavedDraft, draftOf, newDishStart, parseSavedFields } from '~/lib/form-draft'
import type { ResizedPhoto } from './photo-upload'

const DB_NAME = 'jisui-log-drafts'
const STORE = 'new-dish'
const FIELDS = 'fields'
const PHOTO = 'photo'

let opened: Promise<IDBDatabase | null> | undefined
let storedPhoto: ResizedPhoto | null | undefined

const settle = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

const finish = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(tx.error)
  })

function database() {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch(() => null)
  return opened
}

async function write(change: (store: IDBObjectStore) => void) {
  const db = await database()
  if (!db) return
  try {
    const tx = db.transaction(STORE, 'readwrite')
    change(tx.objectStore(STORE))
    await finish(tx)
  } catch {}
}

const isPhoto = (value: unknown): value is ResizedPhoto => {
  const photo = value as Partial<ResizedPhoto> | undefined
  return photo?.full instanceof Blob && photo.thumb instanceof Blob
}

export async function loadNewDishDraft(): Promise<SavedDraft<ResizedPhoto> | null> {
  storedPhoto = undefined
  const db = await database()
  if (!db) return null
  try {
    const store = db.transaction(STORE).objectStore(STORE)
    const [rawFields, rawPhoto] = await Promise.all([settle(store.get(FIELDS)), settle(store.get(PHOTO))])
    const fields = parseSavedFields(rawFields)
    if (!fields) return null
    const photo = isPhoto(rawPhoto) ? rawPhoto : null
    storedPhoto = photo
    return { fields, photo }
  } catch {
    return null
  }
}

export function saveNewDishDraft(snapshot: FormSnapshot<ResizedPhoto>) {
  const { fields, photo } = draftOf(snapshot)
  const photoChanged = photo !== storedPhoto
  storedPhoto = photo
  return write((store) => {
    store.put(fields, FIELDS)
    if (!photoChanged) return
    if (photo) store.put(photo, PHOTO)
    else store.delete(PHOTO)
  })
}

export function clearNewDishDraft() {
  storedPhoto = null
  return write((store) => {
    store.delete(FIELDS)
    store.delete(PHOTO)
  })
}

export const hasNewDishDraft = async () => newDishStart(await loadNewDishDraft(), '').restored
