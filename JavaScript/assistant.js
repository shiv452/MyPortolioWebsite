// Portfolio AI assistant UI
(function () {
    var button = document.getElementById('assistantLauncher');
    var panel = document.getElementById('assistantPanel');
    var closeButton = document.getElementById('assistantClose');
    var form = document.getElementById('assistantForm');
    var input = document.getElementById('assistantInput');
    var messages = document.getElementById('assistantMessages');
    var suggestions = document.querySelectorAll('[data-assistant-question]');
    var widget = button ? button.closest('.assistant-widget') : null;

    if (!button || !panel || !form || !input || !messages) return;

    document.addEventListener('mousemove', function (event) {
        var mascot = button.querySelector('.guide-mascot');
        if (!mascot) return;
        var rect = mascot.getBoundingClientRect();
        var dx = event.clientX - (rect.left + rect.width / 2);
        var dy = event.clientY - (rect.top + rect.height / 2);
        var x = Math.max(-3, Math.min(3, dx / 90));
        var y = Math.max(-3, Math.min(3, dy / 90));
        mascot.style.setProperty('--eye-x', x.toFixed(1) + 'px');
        mascot.style.setProperty('--eye-y', y.toFixed(1) + 'px');
    });

    function setOpen(open) {
        panel.classList.toggle('open', open);
        panel.setAttribute('aria-hidden', open ? 'false' : 'true');
        button.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (widget) widget.classList.toggle('open', open);
        if (open) setTimeout(function () { input.focus(); }, 180);
    }

    button.addEventListener('click', function () { setOpen(!panel.classList.contains('open')); });
    if (closeButton) closeButton.addEventListener('click', function () { setOpen(false); });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') setOpen(false);
    });

    function portfolioFallback(message) {
        var q = message.toLowerCase();
        if (/hello|hi\b|hey|good morning|good evening/.test(q)) {
            return 'Hello! I’m Portfolio Guide. I can answer questions about Shivam’s QA experience, skills, projects, education, achievements, and contact details.';
        }
        if (/skill|technology|tech stack|automation|selenium|java|python/.test(q)) {
            return 'Shivam specializes in QA automation and quality engineering: Selenium, Playwright, RestAssured, Java, Python, JavaScript, SQL, Cucumber, JUnit, TestNG, Postman, Jenkins, Git, Azure DevOps, and banking-domain validation.';
        }
        if (/experience|job|company|finastra|work/.test(q)) {
            return 'Shivam is a Software Engineer in Test at Finastra, working in banking automation and hybrid payment testing across SWIFT, ISO 20022, CBPR+, APIs, IBM MQ, and SFTP. He previously worked as a uTest freelancer and has over 4 years of engineering experience.';
        }
        if (/project|github|portfolio/.test(q)) {
            return 'Key projects include a Selenium/Cucumber Test Automation Suite, this responsive portfolio website, an Airbnb NYC data-analysis case study, and multiple AI-first product management case studies.';
        }
        if (/education|study|degree|college|data science/.test(q)) {
            return 'Shivam has an Advanced Certificate Programme in Data Science and a Bachelor’s degree in Electronics and Communication Engineering.';
        }
        if (/award|certificate|achievement|recognition/.test(q)) {
            return 'The Professional and Certificate section includes Finastra recognition, professional awards, college certificates, and AI-first product management case studies.';
        }
        if (/resume|cv|download/.test(q)) {
            return 'Available resumes and project documents can be downloaded from the Download Resume section in the Contact area.';
        }
        if (/contact|email|hire|opportunity|reach/.test(q)) {
            return 'You can reach Shivam at shivamgoyal452@gmail.com or use the Contact form and LinkedIn/GitHub links on this portfolio.';
        }
        return 'I can help with Shivam’s Finastra and QA experience, automation skills, projects, data science background, achievements, resumes, or contact details. Try asking “What are his strongest skills?”';
    }

    function addMessage(text, role) {
        var item = document.createElement('div');
        item.className = 'assistant-message assistant-message-' + role;

        var label = document.createElement('span');
        label.className = 'assistant-message-label';
        label.textContent = role === 'user' ? 'You' : 'Portfolio Guide';

        var bubble = document.createElement('div');
        bubble.className = 'assistant-bubble';
        bubble.textContent = text;

        item.appendChild(label);
        item.appendChild(bubble);
        messages.appendChild(item);
        messages.scrollTop = messages.scrollHeight;
        return item;
    }

    function addTyping() {
        var item = document.createElement('div');
        item.className = 'assistant-message assistant-message-assistant assistant-typing';
        item.innerHTML = '<span class="assistant-message-label">Portfolio Guide</span><div class="assistant-bubble"><span></span><span></span><span></span></div>';
        messages.appendChild(item);
        messages.scrollTop = messages.scrollHeight;
        return item;
    }

    async function sendMessage(message) {
        var clean = message.trim();
        if (!clean) return;

        addMessage(clean, 'user');
        input.value = '';
        input.disabled = true;
        form.querySelector('button[type="submit"]').disabled = true;

        var typing = addTyping();
        if (widget) widget.classList.add('thinking');
        try {
            var response = await fetch('/.netlify/functions/portfolio-chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: clean })
            });

            var data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Assistant unavailable');
            typing.remove();
            addMessage(data.answer, 'assistant');
            if (widget) {
                widget.classList.remove('thinking');
                widget.classList.add('happy');
                setTimeout(function () { widget.classList.remove('happy'); }, 1600);
            }
        } catch (error) {
            var fallbackResponse = portfolioFallback(clean);
            typing.remove();
            addMessage(fallbackResponse, 'assistant');
            if (widget) {
                widget.classList.remove('thinking');
                widget.classList.add('happy');
                setTimeout(function () { widget.classList.remove('happy'); }, 1600);
            }
        } finally {
            input.disabled = false;
            form.querySelector('button[type="submit"]').disabled = false;
            input.focus();
        }
    }

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        sendMessage(input.value);
    });

    suggestions.forEach(function (buttonElement) {
        buttonElement.addEventListener('click', function () {
            sendMessage(buttonElement.dataset.assistantQuestion);
        });
    });
})();
