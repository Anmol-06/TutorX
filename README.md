<div align="center">
  <h1>🚀 TutorX</h1>
  <h3>AI-Powered Adaptive Learning Platform & Concept Sandbox</h3>
  
  <p>
    TutorX is a state-of-the-art, full-stack AI educational web app that delivers personalized, textbook-depth lessons on any topic. It decomposes syllabi into structured topic trees and generates rich explanations tailored to each student's specific learning style.
  </p>

  <p>
    <a href="http://tutorx-env.eba-ckfskryp.ap-south-1.elasticbeanstalk.com/" target="_blank">
      <img src="https://img.shields.io/badge/Live_Demo-TutorX-0078D4?style=for-the-badge&logo=amazon-aws" alt="Live Demo" />
    </a>
  </p>
  
  <div>
    <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
    <img src="https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E" alt="Vite" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind" />
    <img src="https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi" alt="FastAPI" />
    <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
    <img src="https://img.shields.io/badge/Docker-2CA5E0?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
    <img src="https://img.shields.io/badge/AWS-232F3E?style=for-the-badge&logo=amazon-aws&logoColor=white" alt="AWS" />
  </div>
</div>

---

## ✨ Key Features

- 🎯 **Student Profile Intake** — Multi-step onboarding captures grade level, subject, prior knowledge, strengths/weaknesses, delivery style, and language.
- 🌳 **Syllabus Decomposition** — Breaks down custom topics or pasted multi-unit syllabi into structured `unit → topic → subtopic` trees with complexity estimation using Google Gemini.
- 📚 **Deep Content Generation** — Each subtopic gets a full lesson: multi-paragraph explanation, key terms, equations (LaTeX), Mermaid diagrams, Wikimedia reference images, mnemonics, comparison tables, and quizzes.
- 🎭 **Learning Style Re-voicing** — Switch between *Standard Textbook*, *Gen Z Slang*, *Explain Like I'm 5*, and *Exam-focused* styles on any section, preserving all factual content and rendering real-time Markdown.
- ⚡ **Real-Time Streaming** — Progressive rendering via Server-Sent Events (SSE) for zero-latency UX.
- 📝 **Interactive Quizzes** — Auto-generated multiple-choice questions with immediate distractor analysis.
- 🔊 **Text-to-Speech** — Listen to explanations with a single click using the Web Speech API.
- 🔐 **Robust Authentication** — JWT-based stateless auth, Google OAuth 2.0, bcrypt hashing, and asynchronous email verification via SMTP.
- 🔄 **Guest-to-Account Migration** — Seamlessly migrates localStorage guest data to the SQLite database on first login.

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 18, Vite, Tailwind CSS 4 | Rapid component rendering, glassmorphic UI, micro-animations. |
| **Backend** | FastAPI, Python 3.10 | Asynchronous REST endpoints, SSE streaming. |
| **AI Engine** | Google Gemini API | Structured JSON generation (`gemini-3.1-flash-lite`). |
| **Database** | SQLite, SQLAlchemy | Async relational persistence for user accounts and syllabi. |
| **Auth** | bcrypt, PyJWT | Stateless JWT token auth, secure password hashing, Google OAuth. |
| **Deployment** | Docker, AWS Elastic Beanstalk | Containerized single-stage production deployment on AWS EC2. |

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
2. Create the deployment zip: 
   ```bash
   zip -r tutorx-deploy.zip Dockerfile backend/ frontend/dist/ -x "*.git*" "*node_modules*" "*.venv*" "*__pycache__*" "backend/.env"
   ```
3. Upload & deploy the zip in the Elastic Beanstalk console.
4. Set environment variables in **Configuration → Software → Environment properties**:
   - `GEMINI_API_KEY`, `JWT_SECRET`, `FRONTEND_URL`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `ENVIRONMENT=production`

---

## 🛡️ Security Architecture

TutorX implements production-grade security measures:
- **httpOnly session cookies** with SameSite=Lax (XSS-safe, no tokens in localStorage).
- **bcrypt password hashing** with timing-attack protection on login.
- **Strong password policy** (8+ chars, uppercase, lowercase, digit, special character).
- **Security headers** — X-Frame-Options, HSTS, X-Content-Type-Options, CSP, Referrer-Policy.
- **Rate limiting** via `slowapi` to prevent DDoS and API quota drains.
- **XSS sanitization** on all LLM-generated content before DOM insertion.
- **OAuth CSRF protection** via cryptographic state parameter.

---

## 📂 Project Structure

```text
TutorX/
├── Dockerfile
├── README.md
├── backend/
│   ├── main.py              # FastAPI app, Gemini API, content generation pipeline
│   └── auth/
│       ├── database.py       # Async SQLAlchemy engine
│       ├── models.py         # User, StudentProfile, SyllabusTree ORM models
│       ├── schemas.py        # Pydantic request/response schemas
│       ├── routes.py         # All /api/auth/* endpoints
│       └── security.py       # JWT + bcrypt helpers
└── frontend/
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── index.css
        ├── contexts/AuthContext.jsx
        └── components/       # React UI Components
```

---

<div align="center">
  <i>Built with ❤️ for IBM SkillsBuild Gen AI & Cloud Computing Internship</i>
</div>
