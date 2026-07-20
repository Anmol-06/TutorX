# TutorX — AI-Powered Adaptive Learning Platform

TutorX is a full-stack AI educational web app that delivers personalized, textbook-depth lessons on any topic. It uses Google Gemini to decompose syllabi into structured topic trees, generate rich explanations with diagrams, mnemonics, quizzes, and comparison tables, and re-voice content into different learning styles — all tailored to each student's profile.

## Features

- **Student Profile Intake** — Multi-step onboarding captures grade level, subject, prior knowledge, strengths/weaknesses, delivery style, and language.
- **Syllabus Decomposition** — Breaks down custom topics or pasted multi-unit syllabi into structured unit → topic → subtopic trees with complexity estimation.
- **Deep Content Generation** — Each subtopic gets a full lesson: multi-paragraph explanation, key terms, equations (LaTeX), Mermaid diagrams, Wikimedia reference images, mnemonics, comparison tables, and quizzes.
- **Learning Style Re-voicing** — Switch between *Standard Textbook*, *Gen Z Slang*, *Explain Like I'm 5*, and *Exam-focused* styles on any section, preserving all factual content.
- **Real-Time Streaming** — Progressive rendering via Server-Sent Events (SSE).
- **Interactive Quizzes** — Auto-generated multiple-choice questions with explanations.
- **Text-to-Speech** — Listen to explanations with a single click.
- **Auth System** — Email/password registration with email verification, Google OAuth, session cookies (httpOnly, SameSite=Lax).
- **Guest-to-Account Migration** — Seamlessly migrates localStorage data to the database on first login.
- **Security Hardened** — Rate limiting, security headers (HSTS, X-Frame-Options, CSP), XSS sanitization, strong password policy, OAuth CSRF protection.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4 |
| Backend | FastAPI, Python 3.10 |
| AI | Google Gemini (gemini-3.1-flash-lite) |
| Database | SQLite (async via aiosqlite + SQLAlchemy) |
| Auth | bcrypt, python-jose (JWT), httpOnly cookies |
| Deployment | Docker, AWS Elastic Beanstalk |

---

## 🚀 Local Development

### Prerequisites
- **Python 3.10+**
- **Node.js 20+** & **npm**
- A [Google Gemini API Key](https://aistudio.google.com/apikey)

### Step 1: Configure Environment

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` and fill in your keys:
```env
GEMINI_API_KEY=your_gemini_key
JWT_SECRET=your_random_secret    # generate with: python3 -c "import secrets; print(secrets.token_hex(32))"
```

### Step 2: Start the Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

The backend runs on `http://127.0.0.1:8000`.

### Step 3: Start the Frontend

Open a **new terminal**:

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173`. Vite automatically proxies `/api/*` requests to the backend.

### Step 4: Open the App

Navigate to **http://localhost:5173** in your browser.

---

## 🐳 Docker

The Dockerfile serves a pre-built frontend alongside the FastAPI backend in a single container.

**Build the frontend first** (one-time, or after frontend changes):
```bash
cd frontend && npm install && npm run build && cd ..
```

**Build and run the container:**
```bash
docker build -t tutorx-app .
docker run -p 8000:8000 \
  -e GEMINI_API_KEY=your_key \
  -e JWT_SECRET=your_secret \
  -e FRONTEND_URL=http://localhost:8000 \
  tutorx-app
```

Access the app at `http://localhost:8000`.

---

## ☁️ AWS Elastic Beanstalk Deployment

TutorX is deployed on AWS Elastic Beanstalk using the Docker platform.

1. Build the frontend locally: `cd frontend && npm run build && cd ..`
2. Create the deployment zip: `zip -r tutorx-deploy.zip Dockerfile backend/ frontend/dist/ -x "*.git*" "*node_modules*" "*.venv*" "*__pycache__*" "backend/.env"`
3. Upload & deploy the zip in the Elastic Beanstalk console.
4. Set environment variables in **Configuration → Software → Environment properties**:
   - `GEMINI_API_KEY`, `JWT_SECRET`, `FRONTEND_URL`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `ENVIRONMENT=production`

---

## Project Structure

```
TutorX/
├── Dockerfile
├── README.md
├── .gitignore
├── backend/
│   ├── main.py              # FastAPI app, Gemini API, content generation pipeline
│   ├── requirements.txt
│   ├── .env.example          # Template for environment variables
│   └── auth/
│       ├── database.py       # Async SQLAlchemy engine
│       ├── models.py         # User, StudentProfile, SyllabusTree ORM models
│       ├── schemas.py        # Pydantic request/response schemas
│       ├── routes.py         # All /api/auth/* endpoints
│       ├── security.py       # JWT + bcrypt helpers
│       ├── dependencies.py   # FastAPI auth dependencies
│       └── email.py          # SMTP email verification
└── frontend/
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── index.css
        ├── contexts/AuthContext.jsx
        └── components/
            ├── LandingPage.jsx
            ├── Header.jsx
            ├── AuthModal.jsx
            ├── ProfileForm.jsx
            ├── SyllabusInput.jsx
            ├── StudyDashboard.jsx
            ├── TopicContentView.jsx
            ├── ChatInterface.jsx
            ├── Dashboard.jsx
            └── VerifyEmail.jsx
```

---

## Security

TutorX implements production-grade security measures:

- **httpOnly session cookies** with SameSite=Lax (XSS-safe, no tokens in localStorage)
- **bcrypt password hashing** with timing-attack protection on login
- **Strong password policy** (8+ chars, uppercase, lowercase, digit, special character)
- **Security headers** — X-Frame-Options, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy
- **Rate limiting** via slowapi
- **XSS sanitization** on all LLM-generated content before DOM insertion
- **OAuth CSRF protection** via cryptographic state parameter
- **Input validation** with max-length constraints on all user-facing fields
- **API docs disabled in production** (`/docs` and `/redoc` are hidden)
- **Generic error messages** — never reveals whether an email exists or specific failure reasons

---

## License

This project is for educational purposes.

