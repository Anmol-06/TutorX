import os
import json
import re
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from google import genai
from google.genai import types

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

# ---------------------------------------------------------------------------
# Shared request models
# ---------------------------------------------------------------------------

class ExplainRequest(BaseModel):
    topic: str
    vibe: str
    context_block: str

class QuizRequest(BaseModel):
    explanation: str
    context_block: str

# ---------------------------------------------------------------------------
# /api/explain — Streamed explanation
# ---------------------------------------------------------------------------

@app.post("/api/explain")
async def explain_concept(request: ExplainRequest):
    topic = request.topic
    vibe = request.vibe

    prompt = (
        f"You are an expert tutor. Your task is to provide an explanation based on the following student profile context:\n\n"
        f"{request.context_block}\n\n"
        f"Explain the concept of '{topic}'. "
        f"You must strictly adopt the following persona/vibe: '{vibe}'. "
        f"Ensure the complexity matches the student's grade and prior knowledge level, "
        f"and tailor the explanation to their stated strengths/weaknesses and learning style."
    )

    def event_stream():
        try:
            response = client.models.generate_content_stream(
                model="gemini-3.5-flash",
                contents=prompt,
            )
            for chunk in response:
                if chunk.text:
                    data = json.dumps({"text": chunk.text})
                    yield f"data: {data}\n\n"
        except Exception as e:
            error_data = json.dumps({"error": str(e)})
            yield f"data: {error_data}\n\n"
        
        yield "data: [DONE]\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")

# ---------------------------------------------------------------------------
# /api/quiz — Structured quiz generation
# ---------------------------------------------------------------------------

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
        f"to test the user's knowledge.\n\n"
        f"Keep the complexity suitable for the student described in this profile:\n"
        f"{request.context_block}\n\n"
        f"Explanation:\n{request.explanation}"
    )

    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=QuizResponseModel,
                temperature=0.2,
            ),
        )
        return json.loads(response.text)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ---------------------------------------------------------------------------
# /api/decompose-syllabus — Syllabus Decomposition (planning stage only)
# ---------------------------------------------------------------------------

class TopicNode(BaseModel):
    topicId: str = Field(description="Unique topic identifier, e.g. u1_t1")
    topicTitle: str = Field(description="Short, descriptive title of the topic")
    subtopics: list[str] = Field(description="2-5 key subtopics/concepts that each warrant their own explanation")
    complexityLevel: str = Field(description="One of: Foundational, Intermediate, Advanced")
    needsDiagram: bool = Field(description="True if the topic is process-based, spatial, or structural and would benefit from a diagram")
    needsEquations: bool = Field(description="True if the topic involves equations or formulas")

class UnitNode(BaseModel):
    unitId: str = Field(description="Unique unit identifier, e.g. u1")
    unitTitle: str = Field(description="Title of the unit or chapter")
    topics: list[TopicNode] = Field(description="List of individual topics within this unit")

class SyllabusTreeResponse(BaseModel):
    units: list[UnitNode] = Field(description="List of units/chapters decomposed from the syllabus")

class SyllabusDecomposeRequest(BaseModel):
    raw_text: str
    context_block: str


def _strip_markdown_fences(text: str) -> str:
    """Strip markdown code fences that LLMs sometimes wrap around JSON."""
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*\n?", "", cleaned)
    cleaned = re.sub(r"\n?```\s*$", "", cleaned)
    return cleaned.strip()


def _call_decompose_llm(prompt: str) -> dict:
    """
    Call Gemini for syllabus decomposition with one retry on parse failure.
    Uses Pydantic response_schema to enforce strict JSON output.
    """
    last_error = None
    for attempt in range(2):
        try:
            response = client.models.generate_content(
                model="gemini-3.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=SyllabusTreeResponse,
                    temperature=0.1,
                ),
            )
            raw = response.text
            cleaned = _strip_markdown_fences(raw)
            parsed = json.loads(cleaned)
            # Basic structural validation
            if "units" not in parsed or not isinstance(parsed["units"], list):
                raise ValueError("Response missing 'units' array")
            return parsed
        except Exception as e:
            last_error = e
            if attempt == 0:
                continue
    raise last_error


@app.post("/api/decompose-syllabus")
async def decompose_syllabus(request: SyllabusDecomposeRequest):
    prompt = (
        "You are a curriculum architect. Your ONLY task is to decompose the following raw syllabus or topic "
        "into a structured topic tree. Do NOT generate explanations, content, examples, or commentary — "
        "output ONLY the structured breakdown.\n\n"
        "Rules:\n"
        "- If the input is a single topic, treat it as one unit with that topic as the sole entry.\n"
        "- If the input is a multi-unit syllabus, identify all units/chapters.\n"
        "- Break each unit into individual topics.\n"
        "- Break each topic into 2-5 key subtopics/concepts that would each warrant their own explanation.\n"
        "- Estimate complexity per topic (Foundational / Intermediate / Advanced) based on the student context below.\n"
        "- Flag topics that likely need diagrams (process-based, spatial, structural topics) with needsDiagram=true.\n"
        "- Flag topics that likely need equations/formulas with needsEquations=true.\n"
        "- Use IDs like u1, u2 for units and u1_t1, u1_t2 for topics.\n\n"
        f"STUDENT CONTEXT:\n{request.context_block}\n\n"
        f"RAW SYLLABUS / TOPIC INPUT:\n{request.raw_text}"
    )

    try:
        result = _call_decompose_llm(prompt)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Decomposition failed: {str(e)}")
