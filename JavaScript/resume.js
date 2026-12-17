// =========================================
// resume.js - Resume download + custom resume upload manager
// downloadResume() is called form HTML onclick attribute
// Uploaded PDFs persist in Firestore and ZIP archives in Firebase Storage; the built-in
// resumes hard-coded in index.html's <select> are static, not editable.
// Loaded via dynamic import() from resume.js (kept a classic script so its
// functions remain reachable from inline onclick="" attributes in HTML).
// =========================================

// ========= DOWNLOAD
async function downloadResume() {
    var select = document.getElementById('resumeSelect');
    var selected = select ? select.value : '';
    if (!selected) {
        showToast('Please select a resume first', 'error');
        return;
    }

    var selectedOption = select.options[select.selectedIndex];
    var baseName = selectedOption ? selectedOption.textContent.trim() : 'Resume';
    var safeName = baseName.replace(/[\\/:*?"<>|]/g, '-');
    var fileExtension = selectedOption && selectedOption.dataset.fileType === 'zip' ? '.zip' : '.pdf';
    if (!/\.(pdf|zip)$/i.test(safeName)) safeName += fileExtension;

    function openOrDownload(url) {
        var link = document.createElement('a');
        link.href = url;
        link.rel = 'noopener noreferrer';
        link.download = safeName;
        // Do not set target="_blank": mobile browsers often ignore the
        // download attribute on a new tab and open the document as a preview.
        document.body.appendChild(link);
        link.click();
        setTimeout(function () { document.body.removeChild(link); }, 1000);

        var isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent);
        showToast(isAppleMobile
            ? 'If the document opens in preview, use Share → Save to Files.'
            : 'Resume download started', 'success');
    }

    function downloadPdfBlob(blob) {
        var isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent);
        var file = null;
        var canSharePdf = false;
        if (isAppleMobile && typeof File === 'function' && navigator.share && navigator.canShare) {
            try {
                file = new File([blob], safeName, { type: 'application/pdf' });
                canSharePdf = navigator.canShare({ files: [file] });
            } catch (error) {
                canSharePdf = false;
            }
        }
        if (canSharePdf) {
            navigator.share({ files: [file], title: safeName }).then(function () {
                showToast('Choose “Save to Files” in the share menu to save the PDF.', 'success');
            }).catch(function (error) {
                if (error && error.name !== 'AbortError') {
                    showToast('Could not open the share menu. Try opening the PDF and use Share → Save to Files.', 'error');
                }
            });
            return;
        }

        var blobUrl = URL.createObjectURL(blob);
        openOrDownload(blobUrl);
        setTimeout(function () { URL.revokeObjectURL(blobUrl); }, 5 * 60 * 1000);
    }

    if (selected.indexOf('data:application/pdf') === 0) {
        try {
            var comma = selected.indexOf(',');
            var bytes = atob(selected.slice(comma + 1));
            var array = new Uint8Array(bytes.length);
            for (var i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i);
            var blob = new Blob([array], { type: 'application/pdf' });
            downloadPdfBlob(blob);
            return;
        } catch (error) {
            showToast('Unable to open the uploaded PDF', 'error');
            return;
        }
    }

    openOrDownload(selected);
}

// Builds a <option> for an uploaded (Firestore-backed) resume - also used
// to render the initial Firestore read further down this file.
function buildResumeOption(p) {
    var opt = document.createElement('option');
    opt.value = p.fileUrl;
    opt.textContent = p.name;
    opt.dataset.uploaded = '1';
    opt.dataset.fileType = p.fileType || (/\.zip$/i.test(p.name || '') ? 'zip' : 'pdf');
    if (p.storagePath) opt.dataset.storagePath = p.storagePath;
    if (p.id) opt.dataset.id = p.id;
    return opt;
}

// =============== Upload + Delete (Firestore + Firebase Storage)
(function () {
    var sel = document.getElementById('resumeSelect');
    var uploadInput = document.getElementById('resumeUploadInput');
    var uploadButton = document.querySelector('.rw-upload-btn');
    var progressWrap = document.getElementById('resumeUploadProgress');
    var progressBar = document.getElementById('resumeUploadProgressBar');
    var progressStatus = document.getElementById('resumeUploadStatus');
    var cancelButton = document.getElementById('resumeUploadCancel');
    var activeUploadTask = null;

    var hiddenResumes = [];
    try { hiddenResumes = JSON.parse(localStorage.getItem('hiddenStaticResumes') || '[]'); } catch (e) {}
    if (sel) {
        Array.from(sel.options).forEach(function (opt) {
            if (opt.value && hiddenResumes.indexOf(opt.value) !== -1) opt.remove();
        });
    }

    function syncDeleteBtn() {
        var btn = document.getElementById('resumeDeleteBtn');
        if (!btn || !sel) return;
        var opt = sel.options[sel.selectedIndex];
        var isAdmin = document.body.classList.contains('is-admin');
        var canDelete = isAdmin && opt && opt.value && opt.index > 0;
        btn.style.display = canDelete ? 'flex' : 'none';
        btn.disabled = !canDelete;
    }

    if (sel) sel.addEventListener('change', syncDeleteBtn);

    var authObserver = new MutationObserver(syncDeleteBtn);
    authObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    syncDeleteBtn();

    if (uploadInput) {
        uploadInput.addEventListener('change', function (e) {
            if (!document.body.classList.contains('is-admin')) {
                showToast('Sign in as admin to upload resumes', 'error');
                this.value = '';
                return;
            }
            var file = e.target.files[0];
            if (!file) return;
            var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
            var isZip = file.type === 'application/zip' || /\.zip$/i.test(file.name);
            if (!isPdf && !isZip) {
                showToast('Please select a PDF or ZIP file', 'error'); this.value = ''; return;
            }
            if (isPdf && file.size > 600 * 1024) {
                showToast('PDF too large (max 600 KB for mobile downloads)', 'error'); this.value = ''; return;
            }
            if (isZip && file.size > 1024 * 1024 * 1024) {
                showToast('ZIP too large (maximum 1 GB)', 'error'); this.value = ''; return;
            }
            var name = file.name.replace(/\.(pdf|zip)$/i, '');
            var input = this;
            this.value = '';

            if (uploadButton) uploadButton.disabled = true;
            if (input) input.disabled = true;
            if (progressWrap) progressWrap.hidden = false;
            if (progressBar) progressBar.value = 0;
            if (progressStatus) progressStatus.textContent = 'Uploading ' + file.name + '…';
            if (cancelButton) cancelButton.disabled = true;
            showToast('Uploading "' + name + '"...', 'success');

            import('/JavaScript/data-resume.js').then(function (m) {
                return m.uploadResumeFile(file, function (percent) {
                    if (progressBar) progressBar.value = percent;
                    if (progressStatus) progressStatus.textContent = 'Uploading ' + file.name + ' — ' + percent + '%';
                }, function (task) {
                    activeUploadTask = task;
                    if (cancelButton) cancelButton.disabled = false;
                }).then(function (uploadedFile) {
                    activeUploadTask = null;
                    if (cancelButton) cancelButton.disabled = true;
                    if (progressStatus) progressStatus.textContent = 'Saving file details…';
                    return m.addResumeFileDoc({
                        name: name,
                        fileUrl: uploadedFile.fileUrl,
                        fileType: uploadedFile.fileType,
                        storagePath: uploadedFile.storagePath
                    }).then(function (id) {
                        return Object.assign({ id: id, name: name }, uploadedFile);
                    }).catch(function (error) {
                        if (!uploadedFile.storagePath) throw error;
                        return m.deleteResumeStorageFile(uploadedFile.storagePath).catch(function () {}).then(function () {
                            throw error;
                        });
                    });
                });
            }).then(function (data) {
                if (sel) {
                    sel.appendChild(buildResumeOption(data));
                    sel.value = data.fileUrl;
                    syncDeleteBtn();
                }
                showToast('"' + name + '" uploaded - select it and click Download!', 'success');
            }).catch(function (error) {
                if (error && error.code === 'storage/canceled') {
                    showToast('Upload cancelled', 'error');
                } else if (error && error.code === 'storage/unauthorized') {
                    showToast('Storage upload denied. Check the Firebase Storage rules.', 'error');
                } else if (error && error.code === 'storage/bucket-not-found') {
                    showToast('Firebase Storage is not configured for this project yet.', 'error');
                } else {
                    showToast(error && error.message ? error.message : 'Upload failed - check Firebase Storage setup.', 'error');
                }
            }).finally(function () {
                activeUploadTask = null;
                if (uploadButton) uploadButton.disabled = false;
                if (input) input.disabled = false;
                if (progressWrap) progressWrap.hidden = true;
                if (progressBar) progressBar.value = 0;
                if (cancelButton) cancelButton.disabled = false;
            });
        });
    }

    if (cancelButton) {
        cancelButton.addEventListener('click', function () {
            if (activeUploadTask) {
                cancelButton.disabled = true;
                activeUploadTask.cancel();
            }
        });
    }
})();

//=========== Delete Resume (Firestore + Firebase Storage) =======
function deleteUploadResume() {
    if (!document.body.classList.contains('is-admin')) {
        showToast('Sign in as admin to delete resumes', 'error');
        return;
    }

    var sel = document.getElementById('resumeSelect');
    if (!sel) return;
    var opt = sel.options[sel.selectedIndex];
    if (!opt || !opt.value) return;

    var name = opt.textContent.trim();
    if (!confirm('Remove "' + name + '" from the resume list?')) return;

    var id = opt.dataset.id;
    var isUploaded = opt.dataset.uploaded === '1';
    var storagePath = opt.dataset.storagePath || '';

    if (!isUploaded) {
        import('/JavaScript/data-resume.js')
            .then(function (m) { return m.hideStaticResume(opt.value); })
            .catch(function () { showToast('Removed for this session, but server sync failed.', 'error'); });
    }

    opt.remove();
    sel.value = '';
    var btn = document.getElementById('resumeDeleteBtn');
    if (btn) btn.style.display = 'none';
    showToast('"' + name + '" removed from the list.', 'success');

    if (isUploaded && id) {
        import('/JavaScript/data-resume.js')
            .then(function (m) { return m.deleteResumeFileDoc(id, storagePath); })
            .catch(function () { showToast('Failed to delete on the server - it may reappear on reload.', 'error'); });
    }
}

// Initial load: append any Firestore-persisted uploaded resumes to the
// select, alongside the static built-in options already in index.html.
(function () {
    var sel = document.getElementById('resumeSelect');
    if (!sel) return;

    import('/JavaScript/data-resume.js').then(function (m) {
        m.getResumeFiles().then(function (files) {
            Array.from(sel.options).forEach(function (opt) {
                if (opt.dataset.uploaded === '1') opt.remove();
            });

            files.forEach(function (f) {
                if (!f.fileUrl) return;
                if (/^https?:\/\//i.test(f.fileUrl) && /res\.cloudinary\.com/i.test(f.fileUrl) && /\.pdf(?:\?|$)/i.test(f.fileUrl)) return;
                sel.appendChild(buildResumeOption(f));
            });
        }).catch(function () {});

        m.getHiddenResumeFiles().then(function (hidden) {
            Array.from(sel.options).forEach(function (opt) {
                if (opt.value && hidden.indexOf(opt.value) !== -1) opt.remove();
            });
        }).catch(function () {});
    }).catch(function () {});
})();
