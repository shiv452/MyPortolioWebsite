// =========================================
// resume.js - Resume download + custom resume upload manager
// downloadResume() is called form HTML onclick attribute
// Uploaded resumes persist via Fire-store + Cloudinary; the built-in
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
    if (!/\.pdf$/i.test(safeName)) safeName += '.pdf';

    function openOrDownload(url, blobUrl) {
        var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
        var isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);

        if (isIOS && blobUrl) {
            var iosLink = document.createElement('a');
            iosLink.href = blobUrl;
            iosLink.target = '_blank';
            iosLink.rel = 'noopener noreferrer';
            document.body.appendChild(iosLink);
            iosLink.click();
            setTimeout(function () { document.body.removeChild(iosLink); }, 100);
        } else {
            var link = document.createElement('a');
            link.href = url;
            link.rel = 'noopener noreferrer';
            link.download = safeName;
            if (isMobile) link.target = '_blank';
            document.body.appendChild(link);
            link.click();
            setTimeout(function () { document.body.removeChild(link); }, 100);
        }

        showToast('Resume download started', 'success');
    }

    if (selected.indexOf('data:application/pdf') === 0) {
        try {
            var comma = selected.indexOf(',');
            var bytes = atob(selected.slice(comma + 1));
            var array = new Uint8Array(bytes.length);
            for (var i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i);
            var blob = new Blob([array], { type: 'application/pdf' });
            var blobUrl = URL.createObjectURL(blob);
            openOrDownload(blobUrl, blobUrl);
            setTimeout(function () { URL.revokeObjectURL(blobUrl); }, 60000);
            return;
        } catch (error) {
            showToast('Unable to open the uploaded PDF', 'error');
            return;
        }
    }

    openOrDownload(selected, null);
}

// Builds a <option> for an uploaded (Firestore-backed) resume - also used
// to render the initial Firestore read further down this file.
function buildResumeOption(p) {
    var opt = document.createElement('option');
    opt.value = p.fileUrl;
    opt.textContent = p.name;
    opt.dataset.uploaded = '1';
    if (p.id) opt.dataset.id = p.id;
    return opt;
}

// =============== Upload + Delete (Firestore + Cloudinary)
(function () {
    var sel = document.getElementById('resumeSelect');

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

    var uploadInput = document.getElementById('resumeUploadInput');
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
            if (!isPdf) {
                showToast('Please select a PDF file', 'error'); this.value = ''; return;
            }
            if (file.size > 600 * 1024) {
                showToast('PDF too large (max 600 KB for mobile downloads)', 'error'); this.value = ''; return;
            }
            var name = file.name.replace(/\.pdf$/i, '');
            this.value = '';

            showToast('Uploading "' + name + '"...', 'success');
            import('/JavaScript/data-resume.js').then(function (m) {
                return m.uploadResumeFile(file).then(function (fileUrl) {
                    return m.addResumeFileDoc({ name: name, fileUrl: fileUrl }).then(function (id) {
                        return { id: id, name: name, fileUrl: fileUrl };
                    });
                });
            }).then(function (data) {
                if (sel) {
                    sel.appendChild(buildResumeOption(data));
                    sel.value = data.fileUrl;
                    syncDeleteBtn();
                }
                showToast('"' + name + '" uploaded - select it and click Download!', 'success');
            }).catch(function () {
                showToast('Upload failed - check you are signed in as admin.', 'error');
            });
        });
    }
})();

//=========== Delete Resume (Firestore + Cloudinary) =======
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
            .then(function (m) { return m.deleteResumeFileDoc(id); })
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
