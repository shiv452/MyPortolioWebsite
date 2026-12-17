import { auth } from "/firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { removePoem, savePoem, watchPoems } from "/JavaScript/data-poems.js";

(() => {
    const elements = {
        stack: document.getElementById('poemStack'),
        stackStatus: document.getElementById('stackStatus'),
        count: document.getElementById('poemCount'),
        coverCount: document.getElementById('coverCount'),
        cover: document.getElementById('collectionCover'),
        coverBook: document.getElementById('coverBook'),
        reader: document.getElementById('readerLayout'),
        pageStack: document.getElementById('poemStack'),
        openBook: document.getElementById('openBookButton'),
        browseBook: document.getElementById('browseBookButton'),
        coverReturn: document.getElementById('coverReturnButton'),
        collectionNote: document.getElementById('collectionNote'),
        badge: document.getElementById('readerBadge'),
        loginLink: document.getElementById('adminLoginLink'),
        page: document.getElementById('singlePage'),
        title: document.getElementById('poemTitle'),
        body: document.getElementById('poemBody'),
        dedication: document.getElementById('poemDedication'),
        date: document.getElementById('poemDate'),
        moodLabel: document.getElementById('poemMood'),
        kicker: document.getElementById('poemKicker'),
        language: document.getElementById('poemLanguage'),
        pageNumber: document.getElementById('pageNumber'),
        pageCounter: document.getElementById('pageCounter'),
        readerLabel: document.getElementById('readingLabel'),
        previous: document.getElementById('previousButton'),
        next: document.getElementById('nextButton'),
        theme: document.getElementById('readerTheme'),
        font: document.getElementById('fontStyle'),
        sound: document.getElementById('soundMode'),
        textSize: document.getElementById('textSize'),
        contrast: document.getElementById('contrastToggle'),
        cloudTransition: document.getElementById('cloudTransition'),
        dialog: document.getElementById('poemDialog'),
        form: document.getElementById('poemForm'),
        titleInput: document.getElementById('poemTitleInput'),
        languageInput: document.getElementById('poemLanguageInput'),
        themeInput: document.getElementById('poemThemeInput'),
        moodInput: document.getElementById('poemMoodInput'),
        dedicationInput: document.getElementById('poemDedicationInput'),
        bodyInput: document.getElementById('poemBodyInput'),
        formError: document.getElementById('formError'),
        saveButton: document.getElementById('savePoemButton'),
        editButton: document.getElementById('editPoemButton'),
        deleteButton: document.getElementById('deletePoemButton')
    };

    let poems = [];
    let selectedId = null;
    let isAdmin = false;
    let editingId = null;
    let themeOverridden = false;
    let isAnimating = false;
    let hasLoaded = false;
    let audioContext = null;
    let activeAudioNodes = [];
    let activeMaster = null;
    let soundMode = 'auto';
    let activeSoundType = null;
    let audioUnlocked = false;
    let highContrast = false;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const MOOD_LABELS = {
        still: 'Still', dawn: 'Dawn', monsoon: 'Monsoon', garden: 'Garden', night: 'Night'
    };
    const MOOD_SOUNDS = {
        still: 'music', dawn: 'music', monsoon: 'waterfall', garden: 'wind', night: 'wind'
    };

    function setTheme(theme, remember) {
        const allowed = ['linen', 'rose', 'sage', 'night'];
        const value = allowed.includes(theme) ? theme : 'linen';
        elements.page.dataset.theme = value;
        elements.theme.value = value;
        if (remember) {
            themeOverridden = true;
            try { localStorage.setItem('shiv-poetry-reader-theme', value); } catch (error) { /* Theme remains selected for this visit. */ }
        }
    }

    function setFontStyle(style, remember) {
        const value = style === 'modern' ? 'modern' : 'poetic';
        elements.page.dataset.fontStyle = value;
        elements.font.value = value;
        if (remember) {
            try { localStorage.setItem('shiv-poetry-font-style', value); } catch (error) { /* Keep the choice for this visit. */ }
        }
    }

    function setTextSize(size, remember) {
        const value = ['large', 'larger'].includes(size) ? size : 'regular';
        elements.page.dataset.textSize = value;
        elements.textSize.value = value;
        if (remember) {
            try { localStorage.setItem('shiv-poetry-text-size', value); } catch (error) { /* Keep the choice for this visit. */ }
        }
    }

    function setContrast(enabled, remember) {
        highContrast = !!enabled;
        elements.page.classList.toggle('is-high-contrast', highContrast);
        elements.contrast.setAttribute('aria-pressed', String(highContrast));
        elements.contrast.textContent = highContrast ? 'High contrast on' : 'Contrast';
        if (remember) {
            try { localStorage.setItem('shiv-poetry-high-contrast', String(highContrast)); } catch (error) { /* Keep the choice for this visit. */ }
        }
    }

    function getPoemMood(poem) {
        return poem && Object.prototype.hasOwnProperty.call(MOOD_LABELS, poem.mood) ? poem.mood : 'still';
    }

    function getSoundForCurrentPoem() {
        if (soundMode !== 'auto') return soundMode;
        const poem = getSelectedPoem();
        return MOOD_SOUNDS[getPoemMood(poem)] || 'music';
    }

    function stopAmbientSound() {
        const nodes = activeAudioNodes;
        activeAudioNodes = [];
        const master = activeMaster;
        activeMaster = null;
        activeSoundType = null;
        if (!master && nodes.length === 0) return;
        if (master && audioContext) master.gain.setTargetAtTime(0, audioContext.currentTime, 0.12);
        window.setTimeout(() => {
            nodes.forEach((node) => {
                try { node.stop(); } catch (error) { /* It may already be stopped. */ }
            });
        }, 420);
    }

    function createNoiseSource(context) {
        const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const channel = buffer.getChannelData(0);
        for (let index = 0; index < channel.length; index += 1) {
            channel[index] = (Math.random() * 2 - 1) * 0.7;
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        return source;
    }

    function startAmbientSound(mode) {
        if (mode === 'silence' || !audioUnlocked || mode === activeSoundType) return;
        const AudioContextType = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextType) return;
        try {
            if (!audioContext) audioContext = new AudioContextType();
            if (audioContext.state === 'suspended') audioContext.resume();
            stopAmbientSound();
            const context = audioContext;
            const master = context.createGain();
            master.gain.setValueAtTime(0.0001, context.currentTime);
            master.gain.setTargetAtTime(mode === 'music' ? 0.035 : 0.055, context.currentTime + 0.1, 0.8);
            master.connect(context.destination);
            activeMaster = master;

            if (mode === 'music') {
                [174.61, 220, 261.63, 329.63].forEach((frequency, index) => {
                    const tone = context.createOscillator();
                    const volume = context.createGain();
                    tone.type = index === 1 ? 'triangle' : 'sine';
                    tone.frequency.value = frequency;
                    volume.gain.value = index === 0 ? 0.12 : 0.065;
                    tone.connect(volume);
                    volume.connect(master);
                    tone.start();
                    activeAudioNodes.push(tone);
                });
            } else {
                const noise = createNoiseSource(context);
                const filter = context.createBiquadFilter();
                const volume = context.createGain();
                if (mode === 'wind') {
                    filter.type = 'lowpass';
                    filter.frequency.value = 440;
                    filter.Q.value = 0.7;
                    volume.gain.value = 0.24;
                    const breeze = context.createOscillator();
                    const depth = context.createGain();
                    breeze.type = 'sine';
                    breeze.frequency.value = 0.09;
                    depth.gain.value = 190;
                    breeze.connect(depth);
                    depth.connect(filter.frequency);
                    breeze.start();
                    activeAudioNodes.push(breeze);
                } else {
                    filter.type = 'lowpass';
                    filter.frequency.value = 1550;
                    filter.Q.value = 0.35;
                    volume.gain.value = 0.28;
                    const lowRumble = context.createBiquadFilter();
                    lowRumble.type = 'highpass';
                    lowRumble.frequency.value = 120;
                    noise.connect(lowRumble);
                    lowRumble.connect(filter);
                }
                if (mode === 'wind') noise.connect(filter);
                filter.connect(volume);
                volume.connect(master);
                noise.start();
                activeAudioNodes.push(noise);
            }
            activeSoundType = mode;
        } catch (error) {
            console.warn('Ambient audio is unavailable in this browser.', error);
        }
    }

    function setSoundMode(mode, remember) {
        soundMode = ['auto', 'music', 'wind', 'waterfall', 'silence'].includes(mode) ? mode : 'auto';
        elements.sound.value = soundMode;
        if (remember) {
            try { localStorage.setItem('shiv-poetry-sound-mode', soundMode); } catch (error) { /* Keep the choice for this visit. */ }
        }
        const target = getSoundForCurrentPoem();
        if (target === 'silence') stopAmbientSound();
        else startAmbientSound(target);
    }

    function unlockAmbientSound() {
        if (audioUnlocked) return;
        audioUnlocked = true;
        setSoundMode(soundMode, false);
    }

    function formatPoemDate(timestamp) {
        const date = timestamp && typeof timestamp.toDate === 'function'
            ? timestamp.toDate()
            : (timestamp instanceof Date ? timestamp : null);
        if (!date || Number.isNaN(date.getTime())) return '';
        return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
    }

    function getSelectedPoem() {
        return poems.find((poem) => poem.id === selectedId) || poems[0] || null;
    }

    function selectPoem(id, animate) {
        if (isAnimating) return;
        const nextPoem = poems.find((poem) => poem.id === id);
        if (!nextPoem) return;
        const changed = selectedId !== nextPoem.id;
        selectedId = nextPoem.id;
        if (changed && animate && !prefersReducedMotion) {
            isAnimating = true;
            elements.cloudTransition.classList.remove('is-active');
            void elements.cloudTransition.offsetWidth;
            elements.cloudTransition.classList.add('is-active');
            elements.page.classList.add('is-turning');
            window.setTimeout(() => {
                elements.page.classList.remove('is-turning');
                render();
            }, 610);
            window.setTimeout(() => {
                elements.cloudTransition.classList.remove('is-active');
                isAnimating = false;
                render();
            }, 1390);
        } else {
            render();
        }
    }

    function renderStack() {
        elements.stack.replaceChildren();
        elements.count.textContent = String(poems.length);
        elements.coverCount.textContent = poems.length ? poems.length + (poems.length === 1 ? ' poem to read' : ' poems to read') : 'A growing collection';
        elements.collectionNote.textContent = poems.length === 1 ? 'One page in the collection' : 'A growing collection';
        if (!poems.length) {
            elements.stackStatus.hidden = false;
            elements.stackStatus.textContent = hasLoaded ? 'No poems have been published yet.' : 'Gathering the pages…';
            elements.stack.append(elements.stackStatus);
            return;
        }

        elements.stackStatus.hidden = true;
        poems.forEach((poem, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'poem-choice' + (poem.id === selectedId ? ' is-active' : '');
            button.setAttribute('aria-current', poem.id === selectedId ? 'page' : 'false');

            const number = document.createElement('span');
            number.className = 'choice-number';
            number.textContent = String(index + 1).padStart(2, '0');
            const copy = document.createElement('span');
            copy.className = 'choice-copy';
            const title = document.createElement('span');
            title.className = 'choice-title';
            title.classList.toggle('is-hindi', poem.language === 'Hindi');
            title.textContent = poem.title;
            const language = document.createElement('span');
            language.className = 'choice-language';
            language.textContent = (poem.language || 'English') + ' · ' + MOOD_LABELS[getPoemMood(poem)];
            const mark = document.createElement('span');
            mark.className = 'choice-mark';
            mark.setAttribute('aria-hidden', 'true');
            mark.textContent = '✿';
            copy.append(title, language);
            button.append(number, copy, mark);
            button.addEventListener('click', () => selectPoem(poem.id, true));
            elements.stack.append(button);
        });
    }

    function render() {
        renderStack();
        const poem = getSelectedPoem();
        const index = poem ? poems.findIndex((entry) => entry.id === poem.id) : -1;
        const hasPoem = !!poem;

        elements.title.textContent = hasPoem ? poem.title : 'The next page is yours to discover.';
        elements.body.textContent = hasPoem ? poem.body : 'Choose a poem from the collection stack. New pages will appear here as they are published.';
        elements.title.classList.toggle('is-hindi', hasPoem && poem.language === 'Hindi');
        elements.body.classList.toggle('is-hindi', hasPoem && poem.language === 'Hindi');
        elements.title.lang = hasPoem && poem.language === 'Hindi' ? 'hi' : 'en';
        elements.body.lang = hasPoem && poem.language === 'Hindi' ? 'hi' : 'en';
        const mood = getPoemMood(poem);
        elements.page.dataset.mood = mood;
        elements.moodLabel.textContent = hasPoem ? MOOD_LABELS[mood] : '';
        elements.moodLabel.hidden = !hasPoem;
        elements.dedication.textContent = hasPoem && poem.dedication ? '— ' + poem.dedication : '';
        elements.dedication.lang = hasPoem && poem.language === 'Hindi' ? 'hi' : 'en';
        elements.dedication.classList.toggle('is-hindi', hasPoem && poem.language === 'Hindi');
        elements.dedication.hidden = !(hasPoem && poem.dedication);
        const dateLabel = hasPoem ? formatPoemDate(poem.createdAt) : '';
        elements.date.textContent = dateLabel;
        elements.date.dateTime = hasPoem && poem.createdAt && typeof poem.createdAt.toDate === 'function'
            ? poem.createdAt.toDate().toISOString()
            : '';
        elements.date.hidden = !dateLabel;
        elements.language.textContent = hasPoem ? (poem.language || 'English').toUpperCase() : 'A PAGE WAITING';
        elements.kicker.textContent = hasPoem ? (poem.language === 'Hindi' ? 'एक कविता' : 'A POEM') : 'A QUIET PLACE';
        elements.pageNumber.textContent = hasPoem ? String(index + 1).padStart(2, '0') : '—';
        elements.pageCounter.textContent = hasPoem ? 'Page ' + (index + 1) + ' of ' + poems.length : 'Choose a page';
        elements.readerLabel.textContent = hasPoem ? 'ONE PAGE, OPEN' : 'A PAGE WAITING';
        elements.previous.disabled = !hasPoem || index <= 0 || isAnimating;
        elements.next.disabled = !hasPoem || index >= poems.length - 1 || isAnimating;
        elements.editButton.disabled = !isAdmin || !hasPoem;
        elements.deleteButton.disabled = !isAdmin || !hasPoem;
        if (hasPoem && !themeOverridden) setTheme(poem.theme, false);
        if (audioUnlocked) setSoundMode(soundMode, false);
        document.querySelectorAll('.poem-choice').forEach((item, itemIndex) => {
            item.classList.toggle('is-active', hasPoem && poems[itemIndex].id === poem.id);
            item.setAttribute('aria-current', hasPoem && poems[itemIndex].id === poem.id ? 'page' : 'false');
        });
    }

    function moveSelection(direction) {
        const index = poems.findIndex((poem) => poem.id === selectedId);
        const target = poems[index + direction];
        if (target) selectPoem(target.id, true);
    }

    function openCollection(browse) {
        if (!elements.reader.hidden) return;
        if (prefersReducedMotion) return revealReader(browse);
        elements.cover.classList.add('is-opening');
        elements.coverBook.classList.add('is-opening');
        window.setTimeout(() => revealReader(browse), 820);
    }

    function revealReader(browse) {
        document.body.classList.add('collection-open');
        elements.cover.hidden = true;
        elements.reader.hidden = false;
        elements.reader.classList.add('is-entering');
        window.requestAnimationFrame(() => elements.reader.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'start'
        }));
        window.setTimeout(() => elements.reader.classList.remove('is-entering'), prefersReducedMotion ? 20 : 900);
        window.setTimeout(() => {
            const firstPage = elements.pageStack.querySelector('.poem-choice');
            if (browse && firstPage) firstPage.focus({ preventScroll: true });
            else elements.title.focus({ preventScroll: true });
        }, prefersReducedMotion ? 30 : 80);
    }

    function returnToCover() {
        document.body.classList.remove('collection-open');
        elements.reader.hidden = true;
        elements.reader.classList.remove('is-entering');
        elements.cover.hidden = false;
        elements.cover.classList.remove('is-opening');
        elements.coverBook.classList.remove('is-opening');
        window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }

    elements.coverReturn.addEventListener('click', returnToCover);

    function openEditor(poem) {
        if (!isAdmin) return;
        editingId = poem ? poem.id : null;
        elements.form.reset();
        elements.titleInput.value = poem ? poem.title : '';
        elements.languageInput.value = poem ? poem.language : 'English';
        elements.moodInput.value = poem ? getPoemMood(poem) : 'still';
        elements.themeInput.value = poem ? (poem.theme || 'linen') : elements.theme.value;
        elements.dedicationInput.value = poem ? (poem.dedication || '') : '';
        elements.bodyInput.value = poem ? poem.body : '';
        elements.formError.hidden = true;
        elements.saveButton.textContent = poem ? 'Save changes' : 'Publish page';
        document.getElementById('editorTitle').textContent = poem ? 'Edit this page' : 'Add a poem';
        elements.dialog.showModal();
        elements.titleInput.focus();
    }

    function closeEditor() {
        elements.dialog.close();
        editingId = null;
    }

    document.getElementById('addPoemButton').addEventListener('click', () => openEditor(null));
    elements.editButton.addEventListener('click', () => openEditor(getSelectedPoem()));
    document.getElementById('closeDialog').addEventListener('click', closeEditor);
    document.getElementById('cancelDialog').addEventListener('click', closeEditor);
    elements.dialog.addEventListener('click', (event) => {
        if (event.target === elements.dialog) closeEditor();
    });

    elements.form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!isAdmin) return;
        const poem = {
            title: elements.titleInput.value.trim(),
            language: elements.languageInput.value,
            theme: elements.themeInput.value,
            mood: elements.moodInput.value,
            dedication: elements.dedicationInput.value.trim(),
            body: elements.bodyInput.value.trim()
        };
        if (!poem.title || !poem.body) return;
        elements.saveButton.disabled = true;
        elements.saveButton.textContent = 'Saving…';
        elements.formError.hidden = true;
        try {
            const currentEditingId = editingId;
            const result = await savePoem(poem, currentEditingId);
            selectedId = currentEditingId || result.id;
            closeEditor();
        } catch (error) {
            console.error('Could not save this poem.', error);
            elements.formError.textContent = 'Could not save this page. Confirm your admin sign-in and try again.';
            elements.formError.hidden = false;
        } finally {
            elements.saveButton.disabled = false;
            elements.saveButton.textContent = editingId ? 'Save changes' : 'Publish page';
        }
    });

    elements.deleteButton.addEventListener('click', async () => {
        const poem = getSelectedPoem();
        if (!isAdmin || !poem || !window.confirm('Delete “' + poem.title + '” from the collection?')) return;
        elements.deleteButton.disabled = true;
        try {
            await removePoem(poem.id);
            const fallback = poems.find((entry) => entry.id !== poem.id);
            selectedId = fallback ? fallback.id : null;
        } catch (error) {
            console.error('Could not delete this poem.', error);
            window.alert('Could not delete this page. Confirm your admin sign-in and try again.');
        } finally {
            elements.deleteButton.disabled = false;
        }
    });

    elements.openBook.addEventListener('click', () => openCollection(false));
    elements.browseBook.addEventListener('click', () => openCollection(true));
    elements.previous.addEventListener('click', () => moveSelection(-1));
    elements.next.addEventListener('click', () => moveSelection(1));
    elements.theme.addEventListener('change', () => setTheme(elements.theme.value, true));
    elements.font.addEventListener('change', () => setFontStyle(elements.font.value, true));
    elements.sound.addEventListener('change', () => setSoundMode(elements.sound.value, true));
    elements.textSize.addEventListener('change', () => setTextSize(elements.textSize.value, true));
    elements.contrast.addEventListener('click', () => setContrast(!highContrast, true));
    document.addEventListener('pointerdown', unlockAmbientSound, { once: true });
    document.addEventListener('keydown', unlockAmbientSound, { once: true });
    document.addEventListener('keydown', (event) => {
        if (elements.dialog.open || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowRight') moveSelection(1);
        if (event.key === 'ArrowLeft') moveSelection(-1);
    });

    try {
        setTheme(localStorage.getItem('shiv-poetry-reader-theme') || 'linen', false);
    } catch (error) {
        setTheme('linen', false);
    }
    try {
        setFontStyle(localStorage.getItem('shiv-poetry-font-style') || 'poetic', false);
        setSoundMode(localStorage.getItem('shiv-poetry-sound-mode') || 'auto', false);
        setTextSize(localStorage.getItem('shiv-poetry-text-size') || 'regular', false);
        setContrast(localStorage.getItem('shiv-poetry-high-contrast') === 'true', false);
    } catch (error) {
        setFontStyle('poetic', false);
        setSoundMode('auto', false);
        setTextSize('regular', false);
        setContrast(false, false);
    }

    onAuthStateChanged(auth, (user) => {
        isAdmin = !!user;
        document.body.classList.toggle('is-admin', isAdmin);
        elements.badge.textContent = isAdmin ? 'ADMIN MODE' : 'PUBLIC READER';
        elements.loginLink.hidden = isAdmin;
        render();
    });

    watchPoems((nextPoems) => {
        const previousSelected = selectedId;
        poems = nextPoems;
        hasLoaded = true;
        if (!poems.some((poem) => poem.id === selectedId)) selectedId = poems[0] ? poems[0].id : null;
        if (!themeOverridden && selectedId && !previousSelected) {
            const first = getSelectedPoem();
            if (first) setTheme(first.theme, false);
        }
        render();
    }, (error) => {
        console.error('Could not load the poetry collection.', error);
        hasLoaded = true;
        elements.stackStatus.textContent = 'The collection could not load. Please refresh to try again.';
        elements.stack.append(elements.stackStatus);
        elements.count.textContent = '—';
        elements.collectionNote.textContent = 'Connection unavailable';
    });
})();
