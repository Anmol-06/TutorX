# TutorX - Adaptive Concept Sandbox

TutorX is an AI-powered educational web application that allows users to learn complex concepts through personalized, real-time streaming explanations and dynamic quizzes. It features a student intake profile system and a syllabus decomposition pipeline stage to structure lessons.

## Features
- **Student Profile Intake:** Multi-step onboarding to capture grade level, subject/topic, prior knowledge, strengths/weaknesses, delivery style, and language.
- **Syllabus Decomposition:** Breaks down custom topics or pasted multi-unit syllabi into structured unit-topic-subtopic trees, complete with complexity estimation and needs-diagram/needs-equations indicators.
- **Vibe Selection:** Tailor your learning experience ("Strict Academic", "Explain Like I'm 5", "Gen Z Slang", or "Exam-focused").
- **Real-Time Streaming:** Progressive rendering of explanations using Server-Sent Events (SSE).
- **Interactive Quizzes:** Automatically generates a 3-question quiz based on the explanation to test your knowledge.
- **Text-to-Speech:** Listen to the generated explanations with a single click, with voice styling adapted to the vibe.
- **Modern UI:** Sleek glassmorphism design with Tailwind CSS and React.

---

## 🚀 How to Run TutorX Locally

To run TutorX locally, you will run the Python backend and the Vite/React frontend concurrently.

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** & **npm**
- A **Google Gemini API Key** (You can get one from Google AI Studio).

---

### Step 1: Configure the API Key
1. In the project root directory, open the `.env` file.
2. Paste your Gemini API key inside:
   ```env
   GEMINI_API_KEY=your_actual_key_here
   ```
*(Note: Never share your API key publicly. It is safely ignored by `.gitignore`.)*

---

### Step 2: Start the Python Backend Server
Open your terminal in the project root directory:

**For macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

**For Windows:**
```cmd
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
The backend server will run on `http://127.0.0.1:8000`.

---

### Step 3: Start the Vite/React Frontend Development Server
Open a **new terminal window** in the project root directory:

```bash
cd frontend
npm install
npm run dev
```
The frontend server will spin up on `http://localhost:5173` (or another port if 5173 is occupied).

---

### Step 4: Access the Web App
Open your browser and navigate to the address shown in your frontend terminal (usually **http://localhost:5173**).

Vite is configured to automatically proxy requests from `http://localhost:5173/api/*` to the backend on `http://127.0.0.1:8000/api/*`, so everything works seamlessly.

---

## Deployment (Docker)
This project includes a `Dockerfile` optimized for platforms like Render or AWS.
To build and run the combined Docker container locally:
```bash
docker build -t tutorx-app .
docker run -p 8000:8000 -e GEMINI_API_KEY=your_key_here tutorx-app
```
