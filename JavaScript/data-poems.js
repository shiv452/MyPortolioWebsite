// Publicly readable poems; Firestore rules restrict writes to signed-in admins.
import { db } from "/firebase-config.js";
import {
    addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const POEMS_COLLECTION = 'poems';

export function watchPoems(onPoems, onError) {
    return onSnapshot(collection(db, POEMS_COLLECTION), function (snapshot) {
        const poems = snapshot.docs.map(function (entry) {
            return Object.assign({ id: entry.id }, entry.data());
        });
        poems.sort(function (a, b) {
            const first = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
            const second = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
            return first - second;
        });
        onPoems(poems);
    }, onError);
}

export function savePoem(poem, id) {
    const values = {
        title: poem.title,
        language: poem.language,
        body: poem.body,
        theme: poem.theme,
        mood: poem.mood,
        dedication: poem.dedication || '',
        updatedAt: serverTimestamp()
    };
    if (id) return updateDoc(doc(db, POEMS_COLLECTION, id), values);
    values.createdAt = serverTimestamp();
    return addDoc(collection(db, POEMS_COLLECTION), values);
}

export function removePoem(id) {
    return deleteDoc(doc(db, POEMS_COLLECTION, id));
}
