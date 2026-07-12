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


# ---------------------------------------------------------------------------
# /api/generate-topic-content — Deep Content Generation (Stage 3)
# ---------------------------------------------------------------------------

class KeyTerm(BaseModel):
    term: str = Field(description="The technical term being defined")
    definition: str = Field(description="Clear definition of the term")
    example: str = Field(description="Concrete everyday example or analogy")

class EquationDef(BaseModel):
    formula_latex: str = Field(description="The formula in LaTeX format")
    explanation: str = Field(description="Plain-language explanation of what each term means")

class SubtopicSection(BaseModel):
    subtopicTitle: str = Field(description="Title of this subtopic")
    explanation: str = Field(description="Detailed, multi-paragraph, textbook-depth markdown text explaining this subtopic")
    keyTerms: list[KeyTerm] = Field(description="Key terms introduced in this section")
    equations: list[EquationDef] = Field(description="Equations relevant to this section, if any. Empty array if not applicable.")

class TopicContentResponse(BaseModel):
    topicId: str
    sections: list[SubtopicSection]

class TopicContentRequest(BaseModel):
    topicId: str
    topicTitle: str
    subtopics: list[str]
    complexityLevel: str
    needsDiagram: bool
    needsEquations: bool
    context_block: str
    unitTitle: str

def _call_subtopic_llm(prompt: str) -> dict:
    """Call Gemini for a single subtopic with one retry on parse failure."""
    last_error = None
    for attempt in range(2):
        try:
            response = client.models.generate_content(
                model="gemini-3.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=SubtopicSection,
                    temperature=0.2,
                ),
            )
            raw = response.text
            cleaned = _strip_markdown_fences(raw)
            return json.loads(cleaned)
        except Exception as e:
            last_error = e
            if attempt == 0:
                continue
    raise last_error

@app.post("/api/generate-topic-content")
async def generate_topic_content(request: TopicContentRequest):
    topic_id = request.topicId
    complexity = request.complexityLevel
    cache_file = f"cache/{topic_id}_{complexity}.json"

    # Serve from cache if available (Level 1 content is shared across students at the same complexity)
    if os.path.exists(cache_file):
        def stream_cache():
            with open(cache_file, "r") as f:
                data = json.load(f)
            yield f"data: {json.dumps({'type': 'complete', 'topicId': topic_id, 'sections': data['sections']})}\n\n"
        return StreamingResponse(stream_cache(), media_type="text/event-stream")

    def event_stream():
        sections = []
        total = len(request.subtopics)

        try:
            for i, subtopic in enumerate(request.subtopics):
                # Emit progress update
                progress_msg = json.dumps({
                    "type": "progress",
                    "current": i + 1,
                    "total": total,
                    "subtopic": subtopic
                })
                yield f"data: {progress_msg}\n\n"

                # Construct focused prompt for this specific subtopic
                prompt = (
                    f"You are an expert textbook author. Your task is to write a highly detailed, textbook-quality "
                    f"explanation for ONE specific subtopic. Do NOT write a short summary — produce multiple paragraphs "
                    f"with genuine depth.\n\n"
                    f"Unit: {request.unitTitle}\n"
                    f"Topic: {request.topicTitle}\n"
                    f"Subtopic to explain: {subtopic}\n\n"
                    f"Rules:\n"
                    f"- Tailor depth and vocabulary to the following student context: {request.context_block}\n"
                    f"  (If struggling, provide MORE scaffolding and examples, not less material.)\n"
                    f"- Define every technical term the first time it is used with a concrete, everyday example/analogy.\n"
                )

                if request.needsEquations:
                    prompt += (
                        "- This topic involves equations. Include the actual relevant equations/formulas formatted in LaTeX, "
                        "with a plain-language explanation of what each term means.\n"
                    )

                prompt += "\nOutput strictly as the requested JSON schema."

                # Call LLM and append result
                section_data = _call_subtopic_llm(prompt)
                sections.append(section_data)

                # Emit the section as it finishes
                section_msg = json.dumps({
                    "type": "section",
                    "data": section_data
                })
                yield f"data: {section_msg}\n\n"

            # Final payload
            final_data = {
                "topicId": topic_id,
                "sections": sections
            }
            
            # Save to cache
            os.makedirs("cache", exist_ok=True)
            with open(cache_file, "w") as f:
                json.dump(final_data, f)

            yield f"data: {json.dumps({'type': 'complete', 'topicId': topic_id, 'sections': sections})}\n\n"

        except Exception as e:
            error_data = json.dumps({"type": "error", "message": str(e)})
            yield f"data: {error_data}\n\n"
            
        yield "data: [DONE]\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
