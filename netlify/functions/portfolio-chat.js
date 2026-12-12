const knowledge = `
Shivam Goyal is a Software Engineer in Test at Finastra with 4+ years of experience.
Specialties: QA automation, Selenium, Playwright, RestAssured, Java, Python, JavaScript,
Postman, Jenkins, Git, Jira, Azure DevOps, SWIFT MT/MX, ISO 20022, CBPR+, hybrid payments,
API testing, IBM MQ, SFTP, BDD/TDD, and Agentic AI-driven test automation.

Recent experience: Software Engineer in Test at Finastra since Aug 2025; previously uTest
from Apr 2022 to Mar 2025 and Associate QA roles earlier. He built an AI Markdown utility
that accelerated legacy test-case migration by approximately 95% and worked on UniCredit,
Swedbank, SWIFT, ISO 20022, and hybrid payment validation.

Education: Advanced Certificate in Data Science and Bachelor's degree in Electronics and
Communication Engineering.

Projects: Test Automation Suite, Portfolio Website, Airbnb NYC data analysis, and AI-first
product case studies including JAR, EdTech, Meesho, Spotify, growth loops, and UX case studies.

Contact: shivamgoyal452@gmail.com. Portfolio sections: About, Projects, Achievements, and Contact.
`;

function localAnswer(message) {
    const q = String(message || '').toLowerCase();

    if (/hello|hi\b|hey|good morning|good evening/.test(q)) {
        return "Hi! I’m Portfolio Guide. I can help with Shivam’s QA experience, automation skills, projects, education, certifications, or contact details.";
    }
    if (/skill|technology|tech stack|automation|selenium|java|python/.test(q)) {
        return "Shivam specializes in QA automation and quality engineering: Selenium, Playwright, RestAssured, Java, Python, JavaScript, SQL, Cucumber, JUnit, TestNG, Postman, Jenkins, Git, and Azure DevOps. He also has strong banking-domain experience across SWIFT, ISO 20022, CBPR+, APIs, IBM MQ, and SFTP.";
    }
    if (/experience|job|company|finastra|work/.test(q)) {
        return "Shivam is a Software Engineer in Test at Finastra, working on banking automation, payment flows, hybrid payments, API/MQ testing, migration work, and AI-assisted QA productivity. He previously tested products as a uTest freelancer and has over 4 years of engineering experience.";
    }
    if (/project|github|portfolio/.test(q)) {
        return "Key projects include a Selenium/Cucumber Test Automation Suite, this responsive portfolio website, and an Airbnb NYC data-analysis case study. The Projects section also includes AI-first PM and product strategy work. You can jump to the Projects section for more details.";
    }
    if (/education|study|degree|college|data science/.test(q)) {
        return "Shivam completed an Advanced Certificate Programme in Data Science and holds a Bachelor's degree in Electronics and Communication Engineering. His academic and professional interests combine software quality, data science, automation, and product thinking.";
    }
    if (/award|certificate|achievement|recognition/.test(q)) {
        return "Shivam’s Professional and Certificate section includes Finastra recognition, awards and achievement cards, college certificates, professional certificates, and AI-first product management case studies.";
    }
    if (/resume|cv|download/.test(q)) {
        return "You can download an available resume or project document from the Download Resume section in the Contact area. Admin users can upload and remove resume documents.";
    }
    if (/contact|email|hire|opportunity|reach/.test(q)) {
        return "You can reach Shivam at shivamgoyal452@gmail.com. You can also use the Contact form on this portfolio or connect through GitHub and LinkedIn.";
    }

    return "I can help with Shivam’s QA and Finastra experience, automation skills, projects, data science background, achievements, resume downloads, or contact details. Try asking, ‘What are his strongest skills?’";
}

exports.handler = async function (event) {
    const headers = {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS'
    };

    if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
    if (event.httpMethod !== 'POST') {
        return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
    }

    try {
        const body = JSON.parse(event.body || '{}');
        const message = String(body.message || '').trim().slice(0, 800);
        if (!message) {
            return { statusCode: 400, headers, body: JSON.stringify({ error: 'Message is required' }) };
        }

        const apiKey = process.env.OPENAI_API_KEY;
        if (apiKey) {
            const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
            const response = await fetch('https://api.openai.com/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer ' + apiKey,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model,
                    temperature: 0.25,
                    max_tokens: 280,
                    messages: [
                        { role: 'system', content: 'You are Portfolio Guide, Shivam Goyal’s professional portfolio assistant. Answer only from the provided knowledge. Be concise, accurate, warm, and helpful. Do not invent employers, projects, qualifications, or achievements. If information is unavailable, say to use the Contact section. Knowledge:\n' + knowledge },
                        { role: 'user', content: message }
                    ]
                })
            });

            if (response.ok) {
                const data = await response.json();
                const answer = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
                if (answer) {
                    return { statusCode: 200, headers, body: JSON.stringify({ answer, mode: 'ai' }) };
                }
            }
        }

        return { statusCode: 200, headers, body: JSON.stringify({ answer: localAnswer(message), mode: 'portfolio' }) };
    } catch (error) {
        return { statusCode: 500, headers, body: JSON.stringify({ error: 'Assistant is temporarily unavailable' }) };
    }
};
