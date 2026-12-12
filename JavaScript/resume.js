// =========================================
// resume.js - Resume download + custom resume upload manager
// downloadResume() is called form HTML onclick attribute
// Uploaded resumes persist via Firestore + Cloudinary; the built-in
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
    var baseName = selectedOption ? selectedOption.textContent.trim() : 'resume';
    var filename = baseName.replace(/[\\/:*?"<>|]/g, '-') + '.pdf';

    var href = selected;
    if (href.indexOf('res.cloudinary.com') !== -1 && href.indexOf('/upload/') !== -1) {
        href = href.replace('/upload/', '/upload/fl_attachment/');
    }

    try {
        var response = await fetch(href, { mode: 'cors' });
        if (!response.ok) throw new Error('Download request failed');
        var blob = await response.blob();
        blob = new Blob([blob], { type: 'application/pdf' });
        var objectUrl = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = objectUrl;
        link.download = filename;
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        setTimeout(function () {
            document.body.removeChild(link);
            URL.revokeObjectURL(objectUrl);
        }, 1000);
        showToast('Resume download started', 'success');
    } catch (error) {
        window.open(href, '_blank', 'noopener,noreferrer');
        showToast('Resume opened in a new tab', 'info');
    }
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
            if (file.size > 8 * 1024 * 1024) {
                showToast('File too large (max 8 MB)', 'error'); this.value = ''; return;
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
        return Promise.all([m.getResumeFiles(), m.getHiddenResumeFiles()]).then(function (results) {
            return { files: results[0], hidden: results[1] };
        });
    }).then(function (data) {
        var hidden = data.hidden || [];
        Array.from(sel.options).forEach(function (opt) {
            if (opt.value && hidden.indexOf(opt.value) !== -1) opt.remove();
        });
        data.files.forEach(function (f) { sel.appendChild(buildResumeOption(f)); });
    }).catch(function () {
        // Offline or Firestore error - just the static built-in options remain
    });
})();
