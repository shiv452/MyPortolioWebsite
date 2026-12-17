// data-resume.js - Firestore metadata plus Firebase Storage for ZIP archives.
// The built-in resume documents hard-coded in index.html's <select> are static
// assets, not managed here - only owner-uploaded resumes are persisted.
// Loaded via dynamic import() from resume.js (kept a classic script so its
// functions remain reachable from inline onclick="" attributes in HTML).
import { db, storage } from "/firebase-config.js";
import {
    collection, getDocs, addDoc, deleteDoc, doc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
    ref, uploadBytesResumable, getDownloadURL, deleteObject
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";

export async function getResumeFiles() {
    var snap = await getDocs(collection(db, 'resumeFiles'));
    return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
}

export async function addResumeFileDoc(data) {
    var ref = await addDoc(collection(db, 'resumeFiles'), Object.assign({}, data, { createdAt: serverTimestamp() }));
    return ref.id;
}

export async function deleteResumeFileDoc(id, storagePath) {
    if (storagePath) await deleteResumeStorageFile(storagePath);
    return deleteDoc(doc(db, 'resumeFiles', id));
}

export function deleteResumeStorageFile(storagePath) {
    return deleteObject(ref(storage, storagePath));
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

export async function uploadResumeFile(file, onProgress, onTask) {
    var isPdf = file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
    var isZip = file && (file.type === 'application/zip' || /\.zip$/i.test(file.name));
    if (!isPdf && !isZip) throw new Error('Please select a PDF or ZIP file');

    if (isPdf) {
        if (file.size > 600 * 1024) {
            throw new Error('PDF too large (max 600 KB for mobile downloads)');
        }
        var pdfUrl = await new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function () { resolve(reader.result); };
            reader.onerror = function () { reject(new Error('Could not read the PDF')); };
            reader.readAsDataURL(file);
        });
        if (onProgress) onProgress(100);
        return { fileUrl: pdfUrl, fileType: 'pdf', storagePath: '' };
    }

    var maxZipSize = 1024 * 1024 * 1024;
    if (file.size > maxZipSize) throw new Error('ZIP too large (maximum 1 GB)');

    var safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    var storagePath = 'resumeArchives/' + Date.now() + '-' + safeName;
    var uploadTask = uploadBytesResumable(ref(storage, storagePath), file, {
        contentType: 'application/zip',
        contentDisposition: 'attachment; filename="' + safeName.replace(/"/g, '') + '"'
    });
    if (onTask) onTask(uploadTask);

    var downloadUrl = await new Promise(function (resolve, reject) {
        uploadTask.on('state_changed', function (snapshot) {
            if (onProgress && snapshot.totalBytes) {
                onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
            }
        }, reject, function () {
            getDownloadURL(uploadTask.snapshot.ref).then(resolve, reject);
        });
    });

    return { fileUrl: downloadUrl, fileType: 'zip', storagePath: storagePath };
}
