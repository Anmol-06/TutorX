# TutorX - Adaptive Concept Sandbox

TutorX is an AI-powered educational web application that allows users to learn complex concepts through personalized, real-time streaming explanations and dynamic quizzes.

## Features
- **Vibe Selection:** Tailor your learning experience ("Strict Academic", "Explain Like I'm 5", or "Gen Z Slang").
- **Real-Time Streaming:** Progressive rendering of explanations using Server-Sent Events (SSE).
- **Interactive Quizzes:** Automatically generates a 3-question quiz based on the explanation to test your knowledge.
- **Text-to-Speech:** Listen to the generated explanations with a single click, with voice styling adapted to the vibe.
- **Modern UI:** Sleek glassmorphism design with Tailwind CSS.

---

## 🚀 How to Run TutorX Locally

Follow these steps to run the application on your own machine.

### 1. Prerequisites
- **Python 3.10+** installed on your machine.
- A **Google Gemini API Key** (You can get one from Google AI Studio).

### 2. Configure the API Key
1. In the project folder, open the `.env` file (if it doesn't exist, create one by renaming or duplicating the provided `.env.example`).
2. Paste your Gemini API key inside the `.env` file:
   ```env
   GEMINI_API_KEY=your_actual_key_here
   ```
*(Note: Never share your API key publicly or commit it to GitHub. It is safely ignored by `.gitignore` in this project.)*

### 3. Install Dependencies
It's recommended to use a Python virtual environment to keep dependencies isolated.

Open your terminal, navigate to the project directory, and run:

**For macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

**For Windows:**
```cmd
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

### 4. Start the Server
Once the dependencies are installed and the virtual environment is activated, you can launch the backend server.

Run the following command in your terminal:
```bash
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 5. Open the Web App
Open your favorite web browser and navigate to:
👉 **http://127.0.0.1:8000**

You should see the TutorX interface. Enter a topic, choose a vibe, and start learning!

---

## Deployment (Docker)
This project includes a `Dockerfile` optimized for platforms like Render or AWS.
To run the container locally:
```bash
docker build -t tutorx-app .
docker run -p 8000:8000 -e GEMINI_API_KEY=your_key_here tutorx-app
```
