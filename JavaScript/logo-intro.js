// Cinematic first-load logo reveal
(function () {
    var intro = document.getElementById('logoIntro');
    var skip = document.getElementById('logoIntroSkip');
    if (!intro) return;

    var isAdminShortcut = window.location.hash === '#adminEntry';
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var timer;

    function burstParticles() {
        var container = document.getElementById('logoIntroParticles');
        var mark = intro.querySelector('.logo-intro-mark');
        if (!container || !mark || reduceMotion) return;

        var rect = mark.getBoundingClientRect();
        container.innerHTML = '';
        for (var i = 0; i < 22; i++) {
            var particle = document.createElement('span');
            var angle = (Math.PI * 2 * i) / 22 + (Math.random() * 0.28);
            var distance = 52 + Math.random() * 78;
            particle.className = 'logo-intro-particle';
            particle.style.left = (rect.left + rect.width / 2) + 'px';
            particle.style.top = (rect.top + rect.height / 2) + 'px';
            particle.style.setProperty('--dx', (Math.cos(angle) * distance).toFixed(1) + 'px');
            particle.style.setProperty('--dy', (Math.sin(angle) * distance).toFixed(1) + 'px');
            particle.style.setProperty('--delay', (Math.random() * 0.18).toFixed(2) + 's');
            container.appendChild(particle);
        }
    }

    function flyLogoToNavigation() {
        if (reduceMotion) return;

        var source = intro.querySelector('.logo-intro-mark img');
        var target = document.getElementById('logo') || document.querySelector('.nav-sticky-logo');
        if (!source || !target) return;

        var sourceRect = source.getBoundingClientRect();
        var targetRect = target.getBoundingClientRect();
        if (!targetRect.width || !targetRect.height) return;

        var flight = source.cloneNode(true);
        flight.className = 'logo-flight-clone';
        flight.style.left = sourceRect.left + 'px';
        flight.style.top = sourceRect.top + 'px';
        flight.style.width = sourceRect.width + 'px';
        flight.style.height = sourceRect.height + 'px';
        document.body.appendChild(flight);

        var dx = targetRect.left + targetRect.width / 2 - (sourceRect.left + sourceRect.width / 2);
        var dy = targetRect.top + targetRect.height / 2 - (sourceRect.top + sourceRect.height / 2);
        var scale = targetRect.width / sourceRect.width;

        if (flight.animate) {
            flight.animate([
                { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
                { transform: 'translate(' + (dx * 0.72).toFixed(1) + 'px,' + (dy * 0.72).toFixed(1) + 'px) scale(' + (scale * 1.08).toFixed(3) + ') rotate(8deg)', opacity: 0.95, offset: 0.72 },
                { transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(' + scale.toFixed(3) + ') rotate(0deg)', opacity: 0 }
            ], { duration: 1100, delay: 300, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' });
        }

        setTimeout(function () {
            if (flight.parentNode) flight.remove();
            if (target.classList) {
                target.classList.remove('logo-idle');
                void target.offsetWidth;
                target.classList.add('logo-idle');
            }
        }, 1000);
    }

    function closeIntro() {
        if (intro.classList.contains('exit')) return;
        clearTimeout(timer);
        burstParticles();
        flyLogoToNavigation();
        intro.classList.add('exit');
        document.body.classList.remove('logo-intro-active');
        try { sessionStorage.setItem('portfolioLogoIntroSeen', '1'); } catch (error) {}
        setTimeout(function () { intro.hidden = true; }, reduceMotion ? 40 : 1500);
    }

    function replayIntro() {
        intro.hidden = false;
        intro.classList.remove('exit');
        void intro.offsetWidth;
        document.body.classList.add('logo-intro-active');
        playIntroChime();
        timer = setTimeout(closeIntro, reduceMotion ? 150 : 7000);
    }

    window.replayLogoIntro = replayIntro;

    if (skip) skip.addEventListener('click', closeIntro);
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') closeIntro();
    });

    var seen = false;
    try { seen = sessionStorage.getItem('portfolioLogoIntroSeen') === '1'; } catch (error) {}

    if (seen || isAdminShortcut) {
        intro.hidden = true;
    } else {
        document.body.classList.add('logo-intro-active');
        timer = setTimeout(closeIntro, reduceMotion ? 150 : 7000);
    }

    // Web Audio chime initialization
    var audioContext = null;
    var soundEnabled = true;

    function getAudioContext() {
        if (!window.AudioContext && !window.webkitAudioContext) return null;
        if (!audioContext) {
            var Context = window.AudioContext || window.webkitAudioContext;
            audioContext = new Context();
        }
        return audioContext;
    }

    function playIntroChime() {
        if (!soundEnabled || reduceMotion) return;
        var context = getAudioContext();
        if (!context) return;

        function renderChime() {
            var now = context.currentTime;
            var master = context.createGain();
            master.gain.setValueAtTime(0.0001, now);
            master.gain.exponentialRampToValueAtTime(0.12, now + 0.08);
            master.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
            master.connect(context.destination);

            [261.63, 392.00, 523.25].forEach(function (frequency, index) {
                var oscillator = context.createOscillator();
                var gain = context.createGain();
                oscillator.type = index === 0 ? 'sine' : 'triangle';
                oscillator.frequency.setValueAtTime(frequency, now);
                oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.015, now + 0.8);
                gain.gain.setValueAtTime(0.0001, now);
                gain.gain.exponentialRampToValueAtTime(index === 0 ? 0.7 : 0.42, now + 0.12 + index * 0.08);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.22);
                oscillator.connect(gain);
                gain.connect(master);
                oscillator.start(now + index * 0.11);
                oscillator.stop(now + 1.32);
            });
        }

        if (context.state === 'suspended') {
            context.resume().then(renderChime).catch(function () {});
        } else {
            renderChime();
        }
    }

    if (!isAdminShortcut) {
        getAudioContext();
        playIntroChime();

        document.addEventListener('pointerdown', function () {
            playIntroChime();
        }, { once: true });
        document.addEventListener('keydown', function () {
            playIntroChime();
        }, { once: true });
    }
})();
