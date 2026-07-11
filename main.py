import os
import json
import time
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from google import genai
from google.genai import types
from fastapi.staticfiles import StaticFiles

load_dotenv()

app = FastAPI(title="TutorX API", description="Adaptive educational concept sandbox")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY and GEMINI_API_KEY != "your_key_here" else genai.Client()

class ExplainRequest(BaseModel):
    topic: str
    vibe: str

class QuizRequest(BaseModel):
    explanation: str

@app.post("/api/explain")
async def explain_concept(request: ExplainRequest):
    topic = request.topic
    vibe = request.vibe

    prompt = (
        f"You are an expert tutor. Explain the concept of '{topic}'. "
        f"You must strictly adopt the following persona/vibe: '{vibe}'. "
        f"Keep the explanation engaging, accurate, and tailored to this specific persona."
    )

    def event_stream():
        try:
            response = client.models.generate_content_stream(
                model="gemini-3.5-flash",
                contents=prompt,
            )
            for chunk in response:
                if chunk.text:
                    # SSE format: data: {"text": "..."} \n\n
                    data = json.dumps({"text": chunk.text})
                    yield f"data: {data}\n\n"
        except Exception as e:
            error_data = json.dumps({"error": str(e)})
            yield f"data: {error_data}\n\n"
        
        yield "data: [DONE]\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")

# Define strict JSON schema for the Quiz using Pydantic
class QuizQuestion(BaseModel):
    question: str = Field(description="The multiple-choice question.")
    options: list[str] = Field(description="Exactly 4 possible options for the answer.")
    correct_answer_index: int = Field(description="The zero-based index of the correct option in the options array.")

class QuizResponseModel(BaseModel):
    questions: list[QuizQuestion] = Field(description="List of exactly 3 questions.")

@app.post("/api/quiz")
async def generate_quiz(request: QuizRequest):
    prompt = (
        f"Based strictly on the following explanation, generate exactly 3 multiple-choice questions "
        f"to test the user's knowledge.\n\nExplanation:\n{request.explanation}"
    )

    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=QuizResponseModel,
                temperature=0.2, # Lower temperature for more deterministic JSON output
            ),
        )
        return json.loads(response.text)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

app.mount("/", StaticFiles(directory=".", html=True), name="static")

