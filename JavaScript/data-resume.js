// data-resume.js - Firestore + Cloudinary access for uploaded resume files.
// The built-in resume documents hard-coded in index.html's <select> are static
// assets, not managed here - only owner-uploaded resumes are persisted.
// Loaded via dynamic import() from resume.js (kept a classic script so its
// functions remain reachable from inline onclick="" attributes in HTML).
import { db } from "/firebase-config.js";
import {
    collection, getDocs, addDoc, deleteDoc, doc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export async function getResumeFiles() {
    var snap = await getDocs(collection(db, 'resumeFiles'));
    return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
}

export async function addResumeFileDoc(data) {
    var ref = await addDoc(collection(db, 'resumeFiles'), Object.assign({}, data, { createdAt: serverTimestamp() }));
    return ref.id;
}

export function deleteResumeFileDoc(id) {
    return deleteDoc(doc(db, 'resumeFiles', id));
}

export async function getHiddenResumeFiles() {
    var snap = await getDocs(collection(db, 'hiddenResumeFiles'));
    return snap.docs.map(function (d) { return d.data().fileUrl; }).filter(Boolean);
}

export async function hideStaticResume(fileUrl) {
    var ref = await addDoc(collection(db, 'hiddenResumeFiles'), {
        fileUrl: fileUrl,
        hiddenAt: serverTimestamp()
    });
    return ref.id;
}

export async function uploadResumeFile(file) {
    var isPdf = file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
    if (!isPdf) {
        throw new Error('Please select a PDF file');
    }
    if (file.size > 600 * 1024) {
        throw new Error('PDF too large (max 600 KB for mobile downloads)');
    }

    return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () { resolve(reader.result); };
        reader.onerror = function () { reject(new Error('Could not read the PDF')); };
        reader.readAsDataURL(file);
    });
}
