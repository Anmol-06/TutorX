import os
import json
import re
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from dotenv import load_dotenv
import httpx
from google import genai
from google.genai import types
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from starlette.middleware.base import BaseHTTPMiddleware

load_dotenv()

# Auth imports — database and router
from auth.database import create_all_tables
from auth.routes import router as auth_router

_ENVIRONMENT = os.getenv("ENVIRONMENT", "development")

# ---------------------------------------------------------------------------
# Rate Limiter (slowapi)
# ---------------------------------------------------------------------------
limiter = Limiter(key_func=get_remote_address)

# ---------------------------------------------------------------------------
# Security Headers Middleware
# ---------------------------------------------------------------------------
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Inject best-practice security headers on every response."""
    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        if _ENVIRONMENT == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create DB tables on startup; nothing special needed on shutdown."""
    await create_all_tables()
    yield

# Disable interactive docs in production to reduce attack surface
_docs_url = "/docs" if _ENVIRONMENT != "production" else None
_redoc_url = "/redoc" if _ENVIRONMENT != "production" else None

app = FastAPI(
    title="TutorX API",
    description="Adaptive educational concept sandbox",
    lifespan=lifespan,
    docs_url=_docs_url,
    redoc_url=_redoc_url,
)

# NOTE: allow_origins=["*"] with allow_credentials=True is invalid per the
# Fetch spec — browsers silently drop credentials on wildcard origins.
# We specify the Vite dev server explicitly so cookies are actually sent.
_FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[_FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Rate limiter error handler
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Mount auth routes under /api/auth/*
app.include_router(auth_router)

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY and GEMINI_API_KEY != "your_key_here" else genai.Client()

# Model used for all Gemini API calls — centralized so it's easy to swap.
# gemini-3.1-flash-lite has the best free-tier quota (1500+ RPD vs 20 RPD for gemini-3.5-flash)
GEMINI_MODEL = "gemini-3.1-flash-lite"

# Required by Wikimedia API policy: https://w.wiki/4wJS
WIKIMEDIA_UA = "TutorX/1.0 (https://github.com/Anmol-06/TutorX; educational platform) python-httpx/0.28"

# Delay between sequential Gemini API calls within a single request to stay
# well within per-minute rate limits (avoids burst-triggering RPM limits).
API_CALL_DELAY_S = 3.0

# Maximum retries for Gemini API calls that hit 429 RESOURCE_EXHAUSTED.
MAX_GEMINI_RETRIES = 3


def _topic_slug(topic_title: str) -> str:
    """
    Convert a topic title into a safe, compact cache-key component.

    Why: topic_id values (u1_t1, u1_t2, …) are purely positional — any two
    syllabi whose first topic both decompose as "u1_t1" would collide on the
    same cache file.  Incorporating a slug of the human-readable topicTitle
    ensures the key reflects *what the content is*, not just *where it sits*
    in the tree.

    Strategy: lowercase → strip leading/trailing whitespace → replace every
    run of non-alphanumeric characters with a single hyphen → truncate to 48
    chars so filenames stay short on all OSes.
    """
    import re as _re
    slug = topic_title.strip().lower()
    slug = _re.sub(r'[^a-z0-9]+', '-', slug)
    slug = slug.strip('-')[:48]
    return slug or "topic"

def _gemini_call_with_retry(call_fn, *args, **kwargs):
    """
    Synchronous wrapper for any Gemini API call.
    On 429 RESOURCE_EXHAUSTED, or 5xx server errors, sleep and retry.
    """
    import time
    last_exc = None
    for attempt in range(MAX_GEMINI_RETRIES + 1):
        try:
            return call_fn(*args, **kwargs)
        except Exception as e:
            last_exc = e
            err_str = str(e)
            
            # Check for transient errors that warrant a retry
            is_transient = any(x in err_str for x in [
                "429", "RESOURCE_EXHAUSTED", "500", "502", "503", "504", 
                "Error in input stream", "Internal Server Error",
                "Expecting value", "JSONDecodeError"
            ])
            
            if is_transient:
                # Parse retryDelay from the error message (e.g. 'retryDelay: \'27s\'').
                # Fall back to an exponential backoff if not parseable.
                import re as _re
                match = _re.search(r"retry(?:Delay|_delay)[^\d]*(\d+(?:\.\d+)?)", err_str, _re.IGNORECASE)
                delay = float(match.group(1)) if match else (30 * (2 ** attempt))
                delay = min(delay + 2, 120)  # add 2s buffer, cap at 2 min
                print(f"  [API ERROR] Transient error on attempt {attempt+1}/{MAX_GEMINI_RETRIES+1} — sleeping {delay:.1f}s before retry. (Error: {err_str[:60]})")
                if attempt < MAX_GEMINI_RETRIES:
                    time.sleep(delay)
                    continue
            # Non-transient error or retries exhausted — bubble up
            raise last_exc
    raise last_exc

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
                model=GEMINI_MODEL,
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

    return StreamingResponse(
        event_stream(), 
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )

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
            model=GEMINI_MODEL,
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
    Call Gemini for syllabus decomposition with retry-with-backoff on 429.
    Uses Pydantic response_schema to enforce strict JSON output.
    """
    def _do_call():
        response = client.models.generate_content(
            model=GEMINI_MODEL,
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
        if "units" not in parsed or not isinstance(parsed["units"], list):
            raise ValueError("Response missing 'units' array")
        return parsed
    return _gemini_call_with_retry(_do_call)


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

# SubtopicSection is the full data shape used in cache and SSE responses.
# It intentionally does NOT subclass Pydantic for the LLM schema because
# mermaid_code / reference_image are Python dicts added post-generation
# and would confuse Gemini's strict JSON Schema validator.
SubtopicSection = dict  # type alias — sections are plain dicts at runtime

# This is the LLM schema Gemini uses: ONLY the fields the model must produce.
class SubtopicLLMSchema(BaseModel):
    subtopicTitle: str = Field(description="Title of this subtopic")
    explanation: str = Field(description="Detailed, multi-paragraph, textbook-depth markdown text explaining this subtopic")
    keyTerms: list[KeyTerm] = Field(description="Key terms introduced in this section")
    equations: list[EquationDef] = Field(description="Equations relevant to this section, if any. Empty array if not applicable.")

class MermaidDiagramResponse(BaseModel):
    mermaid_code: str = Field(description="ONLY valid Mermaid.js syntax (e.g. flowchart TD). No markdown fences or explanation.")

class MnemonicResponse(BaseModel):
    mnemonic_applicable: bool = Field(description="True if a mnemonic is highly applicable and helpful for memorizing lists/sequences in this subtopic, False otherwise.")
    mnemonic: str = Field(description="The mnemonic itself (acronym, acrostic sentence, or rhyme) if applicable, else empty string.", default="")
    mnemonic_type: str = Field(description="Must be 'acronym', 'acrostic', 'rhyme', or 'none'.", default="none")
    explanation: str = Field(description="Explanation of how the mnemonic maps to the actual concepts if applicable, else empty string.", default="")

class MnemonicRequest(BaseModel):
    subtopicTitle: str
    explanation: str
    keyTerms: list[dict] = []

class ComparisonDimension(BaseModel):
    aspect: str = Field(description="The dimension or aspect of comparison (e.g. 'Number of Layers', 'Design Philosophy').")
    item_1: str = Field(description="Details/value for the first compared item.")
    item_2: str = Field(description="Details/value for the second compared item.")

class ComparisonTableResponse(BaseModel):
    comparison_applicable: bool = Field(description="True if there are genuinely comparable pairs/groups of concepts within the subtopics, False otherwise.")
    compared_items: list[str] = Field(description="Names of the two main items being compared (exactly 2 elements), or empty list if not applicable.", default_factory=list)
    dimensions: list[ComparisonDimension] = Field(description="4-6 meaningful comparison dimensions, or empty list if not applicable.", default_factory=list)

class ComparisonRequest(BaseModel):
    topicTitle: str
    sections: list[dict]

class QuizQuestion(BaseModel):
    question: str = Field(description="A clear, conceptual multiple-choice question testing understanding (recall, application, or targeting a common misconception).")
    options: list[str] = Field(description="Exactly 4 unique options.")
    correct_index: int = Field(description="The 0-based index of the correct option (0, 1, 2, or 3).")
    explanation: str = Field(description="Detailed explanation of why the correct option is correct and why other options are wrong or represent common mistakes.")

class QuizResponse(BaseModel):
    quiz_applicable: bool = Field(description="True if the subtopic contains enough substantive material to warrant a quiz, False if it is pure setup/context.", default=True)
    questions: list[QuizQuestion] = Field(description="3 to 5 multiple-choice questions.", default_factory=list)

class QuizRequest(BaseModel):
    subtopicTitle: str
    explanation: str
    keyTerms: list[dict] = []
    complexityLevel: str

class TopicContentRequest(BaseModel):
    topicId: str
    topicTitle: str
    subtopics: list[str]
    complexityLevel: str
    needsDiagram: bool
    needsEquations: bool
    context_block: str
    unitTitle: str

class RevoiceRequest(BaseModel):
    topicId: str
    topicTitle: str  # Required for scoped cache key — must match the title sent to /api/generate-topic-content
    subtopicTitle: str
    explanation: str
    learningStyle: str
    complexityLevel: str

class RevoiceLLMResponse(BaseModel):
    revoiced_explanation: str
    exam_callout: str | None = Field(default=None, description="Strictly ONLY generated when learningStyle is 'Exam-focused'. Contains the key definitions, exam tips, or formulas that students should remember for exams. Keep this field null or empty for all other learning styles.")


def _call_subtopic_llm(prompt: str) -> dict:
    """Call Gemini for a single subtopic with retry-with-backoff on 429.
    Uses SubtopicLLMSchema — the lean schema without visual fields."""
    def _do_call():
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=SubtopicLLMSchema,
                temperature=0.2,
            ),
        )
        return json.loads(_strip_markdown_fences(response.text))
    return _gemini_call_with_retry(_do_call)


class DiagramClassification(BaseModel):
    visual_type: str = Field(description="Must be 'process' (needs flow diagram), 'structural' (needs real image), or 'none'")

def _classify_visual_need(subtopic_title: str, explanation: str) -> str:
    """
    Returns 'process', 'structural', or 'none'.
    Uses keyword matching against the raw LLM response so partial/verbose
    outputs like 'structural (anatomy)' still match correctly.
    """
    prompt = (
        f"Classify this subtopic into exactly one category based on its content.\n\n"
        f"Categories:\n"
        f"  - process: describes a sequence of steps, a cycle, a pathway, or a flow of events\n"
        f"  - structural: describes physical anatomy, the appearance of a structure, or what something looks like\n"
        f"  - none: conceptual/theoretical content that does not clearly fit either\n\n"
        f"Subtopic: {subtopic_title}\n"
        f"Explanation snippet: {explanation[:800]}\n\n"
        f"Output a JSON object with a single key 'category' whose value is one of: process, structural, none"
    )
    try:
        def _do_call():
            return client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            )
        response = _gemini_call_with_retry(_do_call)
        raw = response.text.lower()
        # Keyword matching — resilient to verbose LLM responses
        if "structural" in raw:
            result = "structural"
        elif "process" in raw:
            result = "process"
        else:
            result = "none"
        print(f"  [CLASSIFY] '{subtopic_title}' => {result} (raw: {response.text[:80]})")
        return result
    except Exception as e:
        print(f"  [CLASSIFY ERROR] '{subtopic_title}' => {e}")
        return "none"


def _generate_mermaid_diagram(subtopic_title: str, explanation: str) -> str | None:
    raw_prompt = (
        f"You are an expert diagram designer. Create a Mermaid.js diagram (flowchart TD or LR) illustrating the key steps of this process.\n"
        f"Rules: Max 5-10 nodes, grounded strictly in the explanation below, clear labels.\n"
        f"Subtopic: {subtopic_title}\n\nExplanation:\n{explanation}\n\n"
        f"OUTPUT ONLY THE MERMAID CODE. NO MARKDOWN FENCES. NO EXPLANATIONS."
    )
    try:
        def _do_call():
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=raw_prompt,
                config=types.GenerateContentConfig(temperature=0.2)
            )
            code = _strip_markdown_fences(response.text)
            if "graph" in code or "flowchart" in code or "sequenceDiagram" in code:
                return code
            return None
        return _gemini_call_with_retry(_do_call)
    except Exception:
        return None

class ImageRelevance(BaseModel):
    score: int = Field(description="Relevance score from 1 to 10")

async def _find_reference_image(subtopic_title: str, subject: str = "general") -> dict | None:
    """
    Find a relevant Wikimedia image for the given subtopic.

    Args:
        subtopic_title: The subtopic name (e.g. "Layering and Modularity in Network Architecture").
        subject: The academic subject domain (e.g. "Computer Networks", "Biology").
                 Injected into both the query-extraction and vision-scoring prompts so
                 the model cannot hallucinate an unrelated domain for the search.

    Returns a dict with imageUrl, title, sourceUrl, license, score — or None if
    no suitable image was found OR if any unhandled error occurs (graceful failure:
    a missing image must never stall the generation pipeline).
    """
    try:
        # ------------------------------------------------------------------
        # 1. Generate a domain-aware search query via LLM
        # ------------------------------------------------------------------
        # FIX 1 & 4: Removed hardcoded "biology" from the prompt.
        # The `subject` parameter now carries the actual domain so the LLM
        # cannot hallucinate an unrelated subject when given e.g. a CS subtopic.
        query_prompt = (
            f"Extract the core 1-3 word noun phrase from this {subject} subtopic for "
            f"a Wikimedia Commons image search. The phrase must be specific to the "
            f"{subject} domain — do NOT substitute terms from other fields.\n"
            f"Subtopic: '{subtopic_title}'.\n"
            f"Output ONLY the search terms, no quotes, no extra text."
        )
        try:
            loop = asyncio.get_event_loop()
            query_resp = await loop.run_in_executor(
                None,
                lambda: _gemini_call_with_retry(
                    client.models.generate_content,
                    model=GEMINI_MODEL,
                    contents=query_prompt,
                    config=types.GenerateContentConfig(temperature=0.1)
                )
            )
            core_term = query_resp.text.strip().strip("'\"")
        except Exception:
            core_term = " ".join(subtopic_title.split()[:3])  # domain-agnostic fallback

        await asyncio.sleep(API_CALL_DELAY_S)

        # ------------------------------------------------------------------
        # 2. Search Wikimedia Commons
        # ------------------------------------------------------------------
        async def fetch_candidates(search_query: str) -> list[dict]:
            url = "https://commons.wikimedia.org/w/api.php"
            params = {
                "action": "query",
                "format": "json",
                "generator": "search",
                "gsrsearch": f"filetype:bitmap {search_query}",
                "gsrnamespace": 6,
                "gsrlimit": 8,
                "prop": "imageinfo",
                "iiprop": "url|extmetadata"
            }
            async with httpx.AsyncClient(headers={"User-Agent": WIKIMEDIA_UA}) as http_client:
                try:
                    resp = await http_client.get(url, params=params, timeout=10.0)
                    data = resp.json()
                except Exception as e:
                    print(f"  [WIKIMEDIA ERROR] {e}")
                    return []

            pages = data.get("query", {}).get("pages", {})
            cands = []
            for page_id, page in pages.items():
                imageinfo = page.get("imageinfo", [])
                if not imageinfo:
                    continue
                info = imageinfo[0]
                ext = info.get("extmetadata", {})
                cands.append({
                    "imageUrl": info.get("url"),
                    "title": page.get("title", "").replace("File:", ""),
                    "sourceUrl": info.get("descriptionurl"),
                    "license": ext.get("LicenseShortName", {}).get("value", "Public Domain")
                })
            return cands

        # FIX 1 & 4: Primary query now prefixes the subject domain so Wikimedia
        # returns domain-relevant results even for ambiguous terms like "layering".
        search_query = f"{subject} {core_term} diagram OR {subject} {core_term} structure"
        print(f"  [IMAGE SEARCH] Extracted core term: '{core_term}' -> Query: '{search_query}'")
        candidates = await fetch_candidates(search_query)

        if len(candidates) < 3:
            # FIX 4: Fallback also uses subject-prefixed term (was inheriting the
            # same domain-hallucination bug as the primary query).
            fallback_first_word = core_term.split()[0]
            fallback_query = f"{subject} {fallback_first_word} diagram OR {subject} {fallback_first_word} structure"
            print(f"  [IMAGE SEARCH] Few candidates. Falling back to: '{fallback_query}'")
            candidates = await fetch_candidates(fallback_query)

        print(f"\n[IMAGE SEARCH] Subtopic: '{subtopic_title}' — Found {len(candidates)} Wikimedia candidates:")
        for i, c in enumerate(candidates):
            print(f"  [{i+1}] {c['title']} | {c['imageUrl']}")

        # ------------------------------------------------------------------
        # 3. Vision-score each candidate with retry-with-backoff (FIX 2 & 3)
        # ------------------------------------------------------------------
        best = None
        for candidate in candidates:
            try:
                async with httpx.AsyncClient(headers={"User-Agent": WIKIMEDIA_UA}) as http_client:
                    img_resp = await http_client.get(candidate["imageUrl"], timeout=8.0, follow_redirects=True)
                    img_resp.raise_for_status()
                    image_bytes = img_resp.content
                    if len(image_bytes) < 2000:
                        print(f"  [SKIP] '{candidate['title']}' — response too small ({len(image_bytes)} bytes)")
                        continue

                content_type = img_resp.headers.get("content-type", "image/jpeg").split(";")[0].strip()
                if content_type not in ("image/jpeg", "image/png", "image/gif", "image/webp"):
                    print(f"  [SKIP] '{candidate['title']}' — unsupported content type: {content_type}")
                    continue

                # FIX 2: Inject subject domain into the scoring prompt so the
                # vision model judges topical relevance, not just visual similarity.
                # Previously the prompt only mentioned the subtopic title, which let
                # anatomically-layered images score high for CS "layering" subtopics.
                vision_prompt = (
                    f"You are evaluating an image for a {subject} educational resource.\n"
                    f"Does this image accurately and clearly depict '{subtopic_title}' "
                    f"as it would be understood in the context of {subject}?\n"
                    f"Rate its relevance on a scale from 1 to 10, where:\n"
                    f"  10 = perfect, clear, labeled diagram or photo directly illustrating "
                    f"'{subtopic_title}' in {subject}\n"
                    f"   1 = completely wrong subject or from an unrelated field\n"
                    f"If the image is from a different academic field (e.g. biology when "
                    f"the subject is {subject}), score it 1-2 regardless of visual quality.\n"
                    f"Output only the JSON."
                )

                # FIX 3: Use _gemini_call_with_retry for vision scoring — the most
                # quota-intensive step (one API call per candidate image).
                response = _gemini_call_with_retry(
                    client.models.generate_content,
                    model=GEMINI_MODEL,
                    contents=[
                        types.Part.from_bytes(data=image_bytes, mime_type=content_type),
                        vision_prompt
                    ],
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=ImageRelevance,
                        temperature=0.1
                    )
                )
                score = json.loads(response.text).get("score", 0)
                print(f"  [VISION SCORE] '{candidate['title']}' → score={score}/10")
                if best is None or score > best["score"]:
                    best = {**candidate, "score": score}
            except Exception as e:
                print(f"  [VISION ERROR] '{candidate.get('title', '?')}' → {e}")
                continue

        if best and best["score"] >= 7:
            print(f"  [SELECTED] '{best['title']}' with score={best['score']}/10")
            return best

        print(f"  [NO MATCH] No image scored >= 7 for '{subtopic_title}'")
        return None

    except Exception as e:
        # FIX 5: Graceful-failure path — any unhandled error (network, quota
        # exhaustion after all retries, etc.) returns None so the section SSE
        # event still fires with reference_image: null. A missing image must
        # NEVER stall the entire generation pipeline.
        print(f"  [IMAGE SEARCH FATAL] '{subtopic_title}' — aborting image search gracefully: {e}")
        return None

def _validate_mnemonic(mnemonic_data: dict) -> bool:
    """
    Validates that a generated mnemonic is internally consistent.
    For acronym/acrostic types, it extracts each word in the mnemonic phrase
    and checks that it appears (case-insensitively) in the explanation field,
    ensuring the mnemonic phrase words match the terms they are mapping to.
    """
    if not mnemonic_data.get("mnemonic_applicable"):
        return True
    
    m_type = mnemonic_data.get("mnemonic_type", "none").lower()
    if m_type not in ("acronym", "acrostic"):
        return True
        
    mnemonic_str = mnemonic_data.get("mnemonic", "")
    explanation_str = mnemonic_data.get("explanation", "")
    
    # Strip common prefixes like "STG-P:" or "Acronym:"
    if ":" in mnemonic_str:
        mnemonic_str = mnemonic_str.split(":", 1)[1]
    
    # Split mnemonic into words, stripping punctuation
    import string
    # Replace common punctuation with space to split cleanly
    clean_str = mnemonic_str.translate(str.maketrans(string.punctuation, ' ' * len(string.punctuation)))
    words = []
    for w in clean_str.split():
        w_clean = w.strip().lower()
        # Filter out common stop words / short words
        if w_clean and w_clean not in (
            "and", "or", "but", "the", "a", "an", "of", "to", "in", "on", "for", "with", "at", "by", "is"
        ):
            words.append(w_clean)
            
    if not words:
        return False
        
    # Check if each word is mentioned in the explanation (case-insensitive)
    explanation_lower = explanation_str.lower()
    for w in words:
        if w not in explanation_lower:
            print(f"  [MNEMONIC VALIDATION FAILED] Word '{w}' from mnemonic phrase '{mnemonic_str.strip()}' not found in explanation: '{explanation_str}'")
            return False
            
    return True


def _validate_comparison_table(ct: dict, sections: list[dict]) -> dict:
    """
    Two-stage guard against hallucinated/broken comparison tables:

    Stage A — Grounding check:
      The model must only compare items that are EXPLICITLY mentioned by name
      within the provided sections' text.  We concatenate all subtopic titles
      and explanation text into a single corpus and verify that every item in
      `compared_items` appears (case-insensitive) somewhere in that corpus.
      If either item is absent, the table is hallucinated → return false.

    Stage B — Differentiation check:
      Any row where item_1 == item_2 (after stripping whitespace) means the
      model copied the same value into both columns, providing zero
      differentiation.  If ANY row has identical values, the whole table is
      treated as broken → return false.

    Returns the validated dict with comparison_applicable potentially
    overridden to False.
    """
    if not ct.get("comparison_applicable"):
        return ct   # already false, nothing to validate

    compared_items = ct.get("compared_items") or []
    dimensions = ct.get("dimensions") or []

    # Build corpus from all section titles + explanations
    corpus = " ".join(
        (s.get("subtopicTitle", "") + " " + s.get("explanation", ""))
        for s in sections
    ).lower()

    # Stage A: confirm each compared item is grounded in the actual sections
    for item in compared_items:
        if item.lower() not in corpus:
            print(
                f"  [COMPARISON INVALID — GROUNDING] Item '{item}' not found in "
                f"any section's text. Discarding hallucinated comparison table."
            )
            ct = dict(ct)  # don't mutate original
            ct["comparison_applicable"] = False
            return ct

    # Stage B: check for identical column values in any row
    for dim in dimensions:
        v1 = (dim.get("item_1") or "").strip()
        v2 = (dim.get("item_2") or "").strip()
        if v1 == v2:
            print(
                f"  [COMPARISON INVALID — IDENTICAL COLS] Dimension '{dim.get('aspect')}' "
                f"has identical values in both columns. Discarding non-differentiating table."
            )
            ct = dict(ct)
            ct["comparison_applicable"] = False
            return ct

    return ct

def _validate_quiz(quiz_data: dict) -> bool:
    """
    Validates that a generated quiz is structurally sound:
    - exactly one correct_index per question (0-3)
    - exactly 4 unique options
    - question and explanation are non-empty
    - explanation does not just restate the question or correct answer
    - 3 to 5 questions
    """
    if not quiz_data.get("quiz_applicable"):
        return True
    
    questions = quiz_data.get("questions")
    if not isinstance(questions, list):
        print("  [QUIZ VALIDATION FAILED] questions is not a list")
        return False
        
    if not (3 <= len(questions) <= 5):
        print(f"  [QUIZ VALIDATION FAILED] invalid number of questions: {len(questions)}")
        return False
        
    for i, q in enumerate(questions):
        if not isinstance(q, dict):
            print(f"  [QUIZ VALIDATION FAILED] question {i} is not a dict")
            return False
            
        question_text = q.get("question", "").strip()
        if not question_text:
            print(f"  [QUIZ VALIDATION FAILED] question {i} has empty text")
            return False
            
        options = q.get("options")
        if not isinstance(options, list) or len(options) != 4:
            print(f"  [QUIZ VALIDATION FAILED] question {i} options list must have exactly 4 items")
            return False
            
        # check unique options
        seen_options = set()
        for idx, opt in enumerate(options):
            if not isinstance(opt, str) or not opt.strip():
                print(f"  [QUIZ VALIDATION FAILED] question {i} option {idx} is empty or not string")
                return False
            opt_clean = opt.strip().lower()
            if opt_clean in seen_options:
                print(f"  [QUIZ VALIDATION FAILED] question {i} has duplicate option: '{opt}'")
                return False
            seen_options.add(opt_clean)
            
        correct_index = q.get("correct_index")
        if not isinstance(correct_index, int) or not (0 <= correct_index <= 3):
            print(f"  [QUIZ VALIDATION FAILED] question {i} has invalid correct_index: {correct_index}")
            return False
            
        explanation = q.get("explanation", "").strip()
        if not explanation:
            print(f"  [QUIZ VALIDATION FAILED] question {i} has empty explanation")
            return False
            
        # explanation must not just restate the question or correct answer
        q_lower = question_text.lower()
        exp_lower = explanation.lower()
        correct_opt_lower = options[correct_index].lower()
        if exp_lower == q_lower or exp_lower == correct_opt_lower or len(explanation) < 15:
            print(f"  [QUIZ VALIDATION FAILED] question {i} explanation is too short or restates the question/answer")
            return False
            
    return True

@app.post("/api/generate-topic-content")
async def generate_topic_content(request: TopicContentRequest):
    topic_id = request.topicId
    complexity = request.complexityLevel
    # Scoped cache key: topic_id + topicTitle slug + complexity.
    # topic_id alone is only positional (u1_t1, u1_t2, …) and collides
    # across different syllabi.  The title slug makes the key content-unique.
    topic_slug = _topic_slug(request.topicTitle)
    cache_file = f"cache/{topic_id}_{topic_slug}_{complexity}.json"

    # Serve from cache if available (Level 1 content is shared across students at the same complexity)
    if os.path.exists(cache_file):
        def stream_cache():
            with open(cache_file, "r") as f:
                data = json.load(f)
            yield f"data: {json.dumps({'type': 'complete', 'topicId': topic_id, 'sections': data['sections']})}\n\n"
        return StreamingResponse(stream_cache(), media_type="text/event-stream")

    # Convert event_stream to an async generator so we can await httpx
    async def event_stream():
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

                # Call LLM and append result with keep-alive heartbeats
                import asyncio
                loop = asyncio.get_event_loop()
                
                llm_task = loop.run_in_executor(None, _call_subtopic_llm, prompt)
                
                # Keep-alive loop: yield SSE comments while waiting for the LLM task
                while not llm_task.done():
                    # Wait for 15 seconds or until task completes
                    done, pending = await asyncio.wait([llm_task], timeout=15.0)
                    if not done:
                        # Yield an SSE comment to keep AWS ALB and Nginx connection alive
                        yield ": keepalive\n\n"
                
                section_data = llm_task.result()
                await asyncio.sleep(API_CALL_DELAY_S)  # inter-call delay: avoid RPM burst
                
                # --- STAGE 4: VISUALS ORCHESTRATION ---
                if request.needsDiagram:
                    vis_type = await loop.run_in_executor(None, _classify_visual_need, subtopic, section_data["explanation"])
                    await asyncio.sleep(API_CALL_DELAY_S)  # delay after classify call
                    
                    if vis_type == "process":
                        yield f"data: {json.dumps({'type': 'visual_progress', 'subtopic': subtopic, 'visualType': 'diagram'})}\n\n"
                        code = await loop.run_in_executor(None, _generate_mermaid_diagram, subtopic, section_data["explanation"])
                        if code:
                            section_data["mermaid_code"] = code
                        await asyncio.sleep(API_CALL_DELAY_S)  # delay after mermaid generation
                            
                    elif vis_type == "structural":
                        yield f"data: {json.dumps({'type': 'visual_progress', 'subtopic': subtopic, 'visualType': 'image'})}\n\n"
                        # Pass the subject domain so query-extraction and vision-scoring
                        # prompts stay in the correct academic field (fixes domain hallucination).
                        img_data = await _find_reference_image(subtopic, subject=request.unitTitle)
                        if img_data:
                            section_data["reference_image"] = img_data
                
                sections.append(section_data)

                # Emit the section as it finishes (now including visuals)
                section_msg = json.dumps({
                    "type": "section",
                    "data": section_data
                })
                yield f"data: {section_msg}\n\n"

            # --- STAGE 5: MNEMONICS & COMPARISON TABLES ---
            yield f"data: {json.dumps({'type': 'progress', 'subtopic': 'Checking for mnemonics...', 'current': total, 'total': total})}\n\n"
            yield f"data: {json.dumps({'type': 'progress', 'subtopic': 'Generating knowledge checks...', 'current': total, 'total': total})}\n\n"

            async def _proc_mnemonic(sec):
                prompt = (
                    f"You are an educational psychology expert specialized in learning aids and memory techniques.\n"
                    f"Subtopic Title: {sec.get('subtopicTitle')}\n"
                    f"Explanation:\n{sec.get('explanation')}\n"
                    f"Key Terms:\n{json.dumps(sec.get('keyTerms', []))}\n\n"
                    f"Task:\n"
                    f"1. Determine whether this subtopic actually benefits from a mnemonic. "
                    f"Mnemonics are highly effective for ordered lists, sequences, steps, or arbitrary groupings that are hard to memorize (e.g., taxonomic ranks, OSI layers, phases of a cycle). "
                    f"They are NOT useful for purely conceptual/logical/causal explanations that are better understood than memorized (e.g. why enzymes denature, how diffusion works). "
                    f"Set `mnemonic_applicable` to true/false accordingly.\n"
                    f"2. If applicable, design ONE genuinely clever, memorable, and high-quality mnemonic (acronym, acrostic sentence, or rhyme) that fits the key terms/concepts of this subtopic perfectly. "
                    f"Do not write generic placeholder sentences. Make it fun, creative, and educationally sound.\n"
                    f"3. Provide a brief explanation of how each part of the mnemonic maps to the actual concepts to make it usable.\n\n"
                    f"CRITICAL SELF-VERIFICATION INSTRUCTION:\n"
                    f"Before finalizing, verify each word/letter in your mnemonic phrase actually starts with or represents the correct corresponding term from the explanation. "
                    f"If any word doesn't match, regenerate that word until it does.\n\n"
                    f"Output strictly as a JSON object matching the requested schema."
                )
                for attempt in range(2):
                    try:
                        def _call():
                            response = client.models.generate_content(
                                model=GEMINI_MODEL,
                                contents=prompt,
                                config=types.GenerateContentConfig(
                                    response_mime_type="application/json",
                                    response_schema=MnemonicResponse,
                                    temperature=0.2 if attempt == 0 else 0.5,
                                ),
                            )
                            return json.loads(_strip_markdown_fences(response.text))
                        mnemonic_data = await loop.run_in_executor(None, lambda: _gemini_call_with_retry(_call))
                        if _validate_mnemonic(mnemonic_data):
                            sec["mnemonic"] = mnemonic_data
                            break
                        else:
                            if attempt == 0:
                                print(f"  [MNEMONIC RETRY] Mnemonic validation failed for '{sec.get('subtopicTitle')}', retrying generation once.")
                                continue
                            sec["mnemonic"] = mnemonic_data
                    except Exception as ex:
                        print(f"  [MNEMONIC ERROR] {sec.get('subtopicTitle')} => {ex}")
                        sec["mnemonic"] = {"mnemonic_applicable": False}

            async def _proc_quiz(sec):
                prompt = (
                    f"You are an expert educator creating formative assessment questions.\n"
                    f"Subtopic Title: {sec.get('subtopicTitle')}\n"
                    f"Explanation:\n{sec.get('explanation')}\n"
                    f"Key Terms:\n{json.dumps(sec.get('keyTerms', []))}\n"
                    f"Complexity Level: {complexity}\n\n"
                    f"Task:\n"
                    f"1. Generate 3 to 5 multiple-choice questions that test deep, conceptual understanding of this subtopic's content.\n"
                    f"2. Ensure questions are not trivia or simple dictionary matches. They must require reading and processing the provided explanation text.\n"
                    f"3. Mix the following question types:\n"
                    f"   - Direct recall/concept definition\n"
                    f"   - Scenario-based/application (testing how concepts apply to situations or what happens when variables change)\n"
                    f"   - At least one question testing a common misconception/trap related to this subtopic (e.g. key errors, false assumptions).\n"
                    f"4. Set `quiz_applicable` to true. If this section is pure introductory context/setup with nothing substantive to test, set `quiz_applicable` to false.\n"
                    f"5. For each question, provide exactly 4 unique choices, a single correct_index (0 to 3), and a thorough explanation explaining why the correct choice is correct and why the distractors are wrong/represent common errors.\n"
                    f"6. CRITICAL: In the explanation field, refer to options using uppercase letters (e.g. 'Option A', 'Option B', 'Option C', 'Option D') or quote/paraphrase the option text. NEVER reference options by 0-based indices or numbers (do not use 'Option 0', 'Option 1', 'Option 2', or 'Option 3').\n\n"
                    f"Output strictly as a JSON object matching the requested schema."
                )
                for attempt in range(2):
                    try:
                        def _call():
                            response = client.models.generate_content(
                                model=GEMINI_MODEL,
                                contents=prompt,
                                config=types.GenerateContentConfig(
                                    response_mime_type="application/json",
                                    response_schema=QuizResponse,
                                    temperature=0.2 if attempt == 0 else 0.5,
                                ),
                            )
                            return json.loads(_strip_markdown_fences(response.text))
                        quiz_data = await loop.run_in_executor(None, lambda: _gemini_call_with_retry(_call))
                        if _validate_quiz(quiz_data):
                            sec["quiz"] = quiz_data
                            break
                        else:
                            if attempt == 0:
                                print(f"  [QUIZ RETRY] Quiz validation failed for '{sec.get('subtopicTitle')}', retrying once.")
                                continue
                            sec["quiz"] = quiz_data
                    except Exception as ex:
                        print(f"  [QUIZ ERROR] {sec.get('subtopicTitle')} => {ex}")
                        sec["quiz"] = {"quiz_applicable": False}

            await asyncio.gather(
                *(_proc_mnemonic(sec) for sec in sections),
                *(_proc_quiz(sec) for sec in sections)
            )
            await asyncio.sleep(API_CALL_DELAY_S)

            yield f"data: {json.dumps({'type': 'progress', 'subtopic': 'Building comparison table...', 'current': total, 'total': total})}\n\n"

            # Check for comparison table
            comparison_table = {"comparison_applicable": False}
            subtopic_summaries = [
                {"subtopicTitle": s.get("subtopicTitle"), "explanation": s.get("explanation", "")[:1200]}
                for s in sections
            ]
            # Build an explicit list of subtopic titles so the model knows exactly
            # what names are available — prevents hallucinating items like OSI/TCP-IP
            # when the topic's actual subtopics never mention them.
            subtopic_titles_list = ", ".join(f"'{s.get('subtopicTitle')}'"
                                             for s in sections)
            comp_prompt = (
                f"You are an expert curriculum designer.\n"
                f"Topic: {request.topicTitle}\n"
                f"The subtopics for this topic are EXACTLY: [{subtopic_titles_list}]\n"
                f"Here is the full generated content for each subtopic:\n"
                f"{json.dumps(subtopic_summaries)}\n\n"
                f"Task:\n"
                f"1. Determine whether there are genuinely comparable pairs/groups WITHIN the above\n"
                f"   subtopics — meaning the items to compare must be EXPLICITLY named and discussed\n"
                f"   in the provided subtopic content above (e.g. both 'OSI Model' and 'TCP/IP Model'\n"
                f"   must each appear by name in the sections). Do NOT use general domain knowledge\n"
                f"   about the subject to propose a comparison that is not grounded in the actual\n"
                f"   content provided. If the subtopics are sequential steps of a single process,\n"
                f"   cover unrelated concepts, or simply do not contain two explicitly named\n"
                f"   comparable items, set comparison_applicable to false.\n"
                f"2. If applicable, identify the two main comparable items and populate\n"
                f"   `compared_items` with exactly their names as used in the content.\n"
                f"3. Generate a structured comparison table with 4-6 meaningful dimensions.\n"
                f"   CRITICAL: Every row's item_1 and item_2 values MUST be genuinely different —\n"
                f"   if you cannot find a real difference for a dimension, omit that dimension\n"
                f"   rather than copy the same text into both columns.\n\n"
                f"Output strictly as a JSON object matching the requested schema."
            )
            try:
                def _call_comp():
                    response = client.models.generate_content(
                        model=GEMINI_MODEL,
                        contents=comp_prompt,
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            response_schema=ComparisonTableResponse,
                            temperature=0.2,
                        ),
                    )
                    return json.loads(_strip_markdown_fences(response.text))
                raw_ct = await loop.run_in_executor(None, lambda: _gemini_call_with_retry(_call_comp))
                # Fix 2: Validate grounding and differentiation before accepting
                comparison_table = _validate_comparison_table(raw_ct, sections)
            except Exception as ex:
                print(f"  [COMPARISON ERROR] {request.topicTitle} => {ex}")

            # Final payload
            final_data = {
                "topicId": topic_id,
                "sections": sections,
                "comparison_table": comparison_table
            }
            
            # Save to cache
            os.makedirs("cache", exist_ok=True)
            with open(cache_file, "w") as f:
                json.dump(final_data, f)

            yield f"data: {json.dumps({'type': 'complete', 'topicId': topic_id, 'sections': sections, 'comparison_table': comparison_table})}\n\n"

        except Exception as e:
            error_data = json.dumps({"type": "error", "message": str(e)})
            yield f"data: {error_data}\n\n"
            
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_stream(), 
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )


@app.post("/api/generate-mnemonic")
async def generate_mnemonic(request: MnemonicRequest):
    prompt = (
        f"You are an educational psychology expert specialized in learning aids and memory techniques.\n"
        f"Subtopic Title: {request.subtopicTitle}\n"
        f"Explanation:\n{request.explanation}\n"
        f"Key Terms:\n{json.dumps(request.keyTerms)}\n\n"
        f"Task:\n"
        f"1. Determine whether this subtopic actually benefits from a mnemonic. "
        f"Mnemonics are highly effective for ordered lists, sequences, steps, or arbitrary groupings that are hard to memorize (e.g., taxonomic ranks, OSI layers, phases of a cycle). "
        f"They are NOT useful for purely conceptual/logical/causal explanations that are better understood than memorized (e.g. why enzymes denature, how diffusion works). "
        f"Set `mnemonic_applicable` to true/false accordingly.\n"
        f"2. If applicable, design ONE genuinely clever, memorable, and high-quality mnemonic (acronym, acrostic sentence, or rhyme) that fits the key terms/concepts of this subtopic perfectly. "
        f"Do not write generic placeholder sentences. Make it fun, creative, and educationally sound.\n"
        f"3. Provide a brief explanation of how each part of the mnemonic maps to the actual concepts to make it usable.\n\n"
        f"CRITICAL SELF-VERIFICATION INSTRUCTION:\n"
        f"Before finalizing, verify each word/letter in your mnemonic phrase actually starts with or represents the correct corresponding term from the explanation. "
        f"If any word doesn't match, regenerate that word until it does.\n\n"
        f"Output strictly as a JSON object matching the requested schema."
    )
    last_exc = None
    for attempt in range(2):
        try:
            def _call():
                response = client.models.generate_content(
                    model=GEMINI_MODEL,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=MnemonicResponse,
                        temperature=0.2 if attempt == 0 else 0.5
                    )
                )
                return json.loads(_strip_markdown_fences(response.text))
            mnemonic_data = _gemini_call_with_retry(_call)
            if _validate_mnemonic(mnemonic_data):
                return mnemonic_data
            else:
                if attempt == 0:
                    print(f"  [API MNEMONIC RETRY] Mnemonic validation failed, retrying once.")
                    continue
                return mnemonic_data
        except Exception as e:
            last_exc = e
            continue
    raise HTTPException(status_code=500, detail=str(last_exc))


@app.post("/api/generate-comparison-table")
async def generate_comparison_table(request: ComparisonRequest):
    subtopic_summaries = [
        {"subtopicTitle": s.get("subtopicTitle"), "explanation": s.get("explanation", "")[:1200]}
        for s in request.sections
    ]
    subtopic_titles_list = ", ".join(f"'{s.get('subtopicTitle')}'"
                                     for s in request.sections)
    prompt = (
        f"You are an expert curriculum designer.\n"
        f"Topic: {request.topicTitle}\n"
        f"The subtopics for this topic are EXACTLY: [{subtopic_titles_list}]\n"
        f"Here is the full generated content for each subtopic:\n"
        f"{json.dumps(subtopic_summaries)}\n\n"
        f"Task:\n"
        f"1. Determine whether there are genuinely comparable pairs/groups WITHIN the above\n"
        f"   subtopics — meaning the items to compare must be EXPLICITLY named and discussed\n"
        f"   in the provided subtopic content above (e.g. both 'OSI Model' and 'TCP/IP Model'\n"
        f"   must each appear by name in the sections). Do NOT use general domain knowledge\n"
        f"   about the subject to propose a comparison that is not grounded in the actual\n"
        f"   content provided. If the subtopics are sequential steps of a single process,\n"
        f"   cover unrelated concepts, or simply do not contain two explicitly named\n"
        f"   comparable items, set comparison_applicable to false.\n"
        f"2. If applicable, identify the two main comparable items and populate\n"
        f"   `compared_items` with exactly their names as used in the content.\n"
        f"3. Generate a structured comparison table with 4-6 meaningful dimensions.\n"
        f"   CRITICAL: Every row's item_1 and item_2 values MUST be genuinely different —\n"
        f"   if you cannot find a real difference for a dimension, omit that dimension\n"
        f"   rather than copy the same text into both columns.\n\n"
        f"Output strictly as a JSON object matching the requested schema."
    )
    try:
        def _call_comp():
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=ComparisonTableResponse,
                    temperature=0.2
                )
            )
            return json.loads(_strip_markdown_fences(response.text))
        raw_ct = _gemini_call_with_retry(_call_comp)
        return _validate_comparison_table(raw_ct, request.sections)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/generate-quiz")
async def generate_quiz(request: QuizRequest):
    prompt = (
        f"You are an expert educator creating formative assessment questions.\n"
        f"Subtopic Title: {request.subtopicTitle}\n"
        f"Explanation:\n{request.explanation}\n"
        f"Key Terms:\n{json.dumps(request.keyTerms)}\n"
        f"Complexity Level: {request.complexityLevel}\n\n"
        f"Task:\n"
        f"1. Generate 3 to 5 multiple-choice questions that test deep, conceptual understanding of this subtopic's content.\n"
        f"2. Ensure questions are not trivia or simple dictionary matches. They must require reading and processing the provided explanation text.\n"
        f"3. Mix the following question types:\n"
        f"   - Direct recall/concept definition\n"
        f"   - Scenario-based/application (testing how concepts apply to situations or what happens when variables change)\n"
        f"   - At least one question testing a common misconception/trap related to this subtopic (e.g. key errors, false assumptions).\n"
        f"5. For each question, provide exactly 4 unique choices, a single correct_index (0 to 3), and a thorough explanation explaining why the correct choice is correct and why the distractors are wrong/represent common errors.\n"
        f"6. CRITICAL: In the explanation field, refer to options using uppercase letters (e.g. 'Option A', 'Option B', 'Option C', 'Option D') or quote/paraphrase the option text. NEVER reference options by 0-based indices or numbers (do not use 'Option 0', 'Option 1', 'Option 2', or 'Option 3').\n\n"
        f"Output strictly as a JSON object matching the requested schema."
    )
    last_exc = None
    for attempt in range(2):
        try:
            def _call():
                response = client.models.generate_content(
                    model=GEMINI_MODEL,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=QuizResponse,
                        temperature=0.2 if attempt == 0 else 0.5
                    )
                )
                return json.loads(_strip_markdown_fences(response.text))
            quiz_data = _gemini_call_with_retry(_call)
            if _validate_quiz(quiz_data):
                return quiz_data
            else:
                if attempt == 0:
                    print(f"  [API QUIZ RETRY] Quiz validation failed, retrying once.")
                    continue
                return quiz_data
        except Exception as e:
            last_exc = e
            continue
    raise HTTPException(status_code=500, detail=str(last_exc))


def _validate_revoiced_explanation(original: str, revoiced: str, learning_style: str) -> bool:
    import difflib
    
    orig_paras = [p.strip() for p in original.split("\n\n") if p.strip()]
    
    # Split revoiced: try \n\n, then fallback to \n
    revoiced_paras = [p.strip() for p in revoiced.split("\n\n") if p.strip()]
    if len(revoiced_paras) <= 1:
        revoiced_paras = [p.strip() for p in revoiced.split("\n") if p.strip()]
    revoiced_paras = [p for p in revoiced_paras if p]

    orig_words = len(original.split())
    revoiced_words = len(revoiced.split())
    ratio = revoiced_words / max(orig_words, 1)
    
    # 1. Programmatic length check: must be >= 70% of original
    if ratio < 0.70:
        print(f"  [REVOICE VALIDATION FAILED] Re-voiced explanation too short: {revoiced_words}/{orig_words} words (ratio: {ratio:.2f} < 0.70)")
        return False

    # 2. Paragraph count check
    if len(revoiced_paras) != len(orig_paras):
        print(f"  [REVOICE VALIDATION FAILED] Paragraph count mismatch: revoiced has {len(revoiced_paras)} vs original {len(orig_paras)}")
        return False

    # 3. Style cross-contamination check
    if learning_style != "Exam-focused":
        revoiced_lower = revoiced.lower()
        if "remember for exams" in revoiced_lower or "exam-focused" in revoiced_lower or "exam board" in revoiced_lower or "remember for the exam" in revoiced_lower:
            print(f"  [REVOICE VALIDATION FAILED] Style cross-contamination: 'Remember for exams' leaked into {learning_style}")
            return False

    # 4. Verbatim check per paragraph (matching corresponding paragraphs)
    for i, (rp, op) in enumerate(zip(revoiced_paras, orig_paras)):
        # Ignore raw equation / short formula blocks
        words = rp.split()
        if len(words) <= 5 or not any(c.isalpha() for c in rp):
            continue
        if "->" in rp or "=" in rp or "→" in rp:
            alphabetic_chars = sum(1 for c in rp if c.isalpha())
            if alphabetic_chars / len(rp) < 0.40:
                continue

        sim = difflib.SequenceMatcher(None, op, rp).ratio()
        if sim > 0.90:
            print(f"  [REVOICE VALIDATION FAILED] Revoiced paragraph {i+1} is too similar to original (ratio: {sim:.2f}):")
            print(f"    Original: {op[:80]}...")
            print(f"    Revoiced: {rp[:80]}...")
            return False

    return True


@app.post("/api/revoice-section")
async def revoice_section(request: RevoiceRequest):
    # 1. Standard textbook is an optimization: return immediately
    if request.learningStyle == "Standard textbook":
        return {"revoiced_explanation": request.explanation, "exam_callout": None}

    # 2. Check Cache — same scoped key used by /api/generate-topic-content
    topic_slug = _topic_slug(request.topicTitle)
    cache_file = f"cache/{request.topicId}_{topic_slug}_{request.complexityLevel}.json"
    if os.path.exists(cache_file):
        try:
            with open(cache_file, "r") as f:
                cache_data = json.load(f)
            
            for section in cache_data.get("sections", []):
                if section.get("subtopicTitle") == request.subtopicTitle:
                    revoiced_dict = section.get("revoiced", {})
                    if request.learningStyle in revoiced_dict:
                        print(f"  [REVOICE CACHE HIT] {request.subtopicTitle} -> {request.learningStyle}")
                        cached_val = revoiced_dict[request.learningStyle]
                        if isinstance(cached_val, dict):
                            return cached_val
                        return {"revoiced_explanation": cached_val, "exam_callout": None}
        except Exception as e:
            print(f"  [REVOICE CACHE READ ERROR] {e}")

    # Build targeted prompt style instructions
    style_instructions = ""
    if request.learningStyle == "Gen Z Slang":
        style_instructions = (
            "- Use a highly conversational, high-energy tone with current Gen Z slang (e.g., 'no cap', 'fr fr', 'slay', 'lowkey', 'vibing', 'main character energy').\n"
            "- Keep the science 100% accurate. All technical terms introduced in the original must remain, but should be framed/explained in this casual slang voice.\n"
            "- Strictly avoid any formal exam callouts, academic bullet summaries, or test-focused blocks. Keep it completely in character."
        )
    elif request.learningStyle == "Explain Like I'm 5":
        style_instructions = (
            "- Use simpler vocabulary, shorter sentences, and vivid, relatable everyday analogies (e.g., comparing cellular processes to everyday household items or toys).\n"
            "- IMPORTANT: You must NOT remove, water down, or simplify the actual scientific concepts or depth present in the original. Use extra scaffolding and clearer analogies to explain the same concepts at the expected complexity level.\n"
            "- Strictly avoid any formal exam callouts, academic bullet summaries, or test-focused blocks."
        )
    elif request.learningStyle == "Exam-focused":
        style_instructions = (
            "- Emphasize precise exam-board terminology and phrasing likely to appear in official mark schemes.\n"
            "- Trim conversational asides and filler words to keep the explanation dense and focused on key definitions and marks.\n"
            "- Extract key takeaways, definitions, formulas, or common pitfalls into the separate 'exam_callout' field of the JSON output.\n"
            "- Do NOT include this 'Remember for exams' block inline within the main 'revoiced_explanation' text. Keep it completely separate."
        )

    # 3. Call LLM to re-voice (with up to 3 retry attempts for validation)
    last_exc = Exception("Failed to generate valid revoiced explanation")
    temperatures = [0.3, 0.5, 0.7]
    
    for attempt, temp in enumerate(temperatures):
        # We construct the prompt dynamically, reinforcing the target style and constraint rules
        prompt = (
            f"You are a pedagogical tone-translation expert. Your job is to rewrite the delivery style of an educational explanation "
            f"WITHOUT altering the underlying factual content, scientific terms introduced, depth, structure, or length.\n\n"
            f"Underlying factual content to rewrite:\n{request.explanation}\n\n"
            f"Target delivery style: {request.learningStyle}\n"
            f"Student's grade / complexity level: {request.complexityLevel}\n\n"
            f"Style Rules for '{request.learningStyle}':\n{style_instructions}\n\n"
            f"Constraint Rules:\n"
            f"1. Your output must cover EVERY distinct point, fact, and paragraph-worth of content present in the original explanation.\n"
            f"2. Do NOT merge, summarize, or compress multiple original paragraphs into one. If the original has 3 paragraphs, your output MUST also have exactly 3 paragraphs covering the same sub-points, in the exact same order.\n"
            f"3. You MUST separate the paragraphs in your 'revoiced_explanation' with exactly two newline characters (\\n\\n) so they render as distinct paragraphs.\n"
            f"4. Do NOT add new facts or omit existing ones.\n"
            f"5. Even technical or equation-containing paragraphs must be re-voiced in tone and phrasing. You must keep the equations or formulas themselves exactly as-is (e.g., '6CO2 + 6H2O + light energy -> C6H12O6 + 6O2' must remain unchanged), but the surrounding sentences explaining the equation must be completely rewritten in the requested style's voice. Do not copy sentences verbatim from the original.\n"
            f"6. The word count of your 'revoiced_explanation' must be within roughly 20% of the original's word count. Do not produce a drastically shorter output.\n"
            f"7. For styles other than 'Exam-focused', the 'exam_callout' field must be null or empty.\n\n"
            f"Output strictly as a JSON object matching this schema: {{ \"revoiced_explanation\": \"...\", \"exam_callout\": \"...\" }}"
        )
        
        try:
            def _call():
                response = client.models.generate_content(
                    model=GEMINI_MODEL,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=RevoiceLLMResponse,
                        temperature=temp,
                    )
                )
                return json.loads(_strip_markdown_fences(response.text))
            
            loop = asyncio.get_running_loop()
            res = await loop.run_in_executor(None, lambda: _gemini_call_with_retry(_call))
            revoiced_explanation = res.get("revoiced_explanation", "").strip()
            exam_callout = res.get("exam_callout", None)
            if exam_callout:
                exam_callout = exam_callout.strip()

            if not revoiced_explanation:
                raise Exception("Empty revoiced explanation returned from LLM")
                
            # Run our validation helper
            if _validate_revoiced_explanation(request.explanation, revoiced_explanation, request.learningStyle):
                # Validation passed! Normalize paragraph breaks to double newlines \n\n
                revoiced_paras = [p.strip() for p in revoiced_explanation.split("\n\n") if p.strip()]
                if len(revoiced_paras) <= 1:
                    revoiced_paras = [p.strip() for p in revoiced_explanation.split("\n") if p.strip()]
                revoiced_explanation = "\n\n".join([p for p in revoiced_paras if p])

                # 4. Write back to Cache
                if os.path.exists(cache_file):
                    try:
                        with open(cache_file, "r") as f:
                            cache_data = json.load(f)
                        
                        updated = False
                        for section in cache_data.get("sections", []):
                            if section.get("subtopicTitle") == request.subtopicTitle:
                                if "revoiced" not in section:
                                    section["revoiced"] = {}
                                
                                if request.learningStyle == "Exam-focused":
                                    section["revoiced"][request.learningStyle] = {
                                        "revoiced_explanation": revoiced_explanation,
                                        "exam_callout": exam_callout
                                    }
                                else:
                                    section["revoiced"][request.learningStyle] = revoiced_explanation
                                updated = True
                                break
                        
                        if updated:
                            with open(cache_file, "w") as f:
                                json.dump(cache_data, f)
                            print(f"  [REVOICE CACHE SAVED] {request.subtopicTitle} -> {request.learningStyle}")
                    except Exception as e:
                        print(f"  [REVOICE CACHE WRITE ERROR] {e}")

                if request.learningStyle == "Exam-focused":
                    return {
                        "revoiced_explanation": revoiced_explanation,
                        "exam_callout": exam_callout
                    }
                else:
                    return {
                        "revoiced_explanation": revoiced_explanation,
                        "exam_callout": None
                    }
            else:
                last_exc = Exception(f"Validation failed on attempt {attempt + 1}")
                print(f"  [REVOICE RETRY] Attempt {attempt + 1} failed validation. Retrying...")
                continue

        except Exception as e:
            last_exc = e
            print(f"  [REVOICE EXCEPTION] Attempt {attempt + 1} failed: {e}")
            continue

    raise HTTPException(status_code=500, detail=f"Revoiced explanation failed validation: {str(last_exc)}")

# ---------------------------------------------------------
# Static Frontend Serving for Single Container Deployment
# ---------------------------------------------------------
frontend_dist_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend", "dist")

if os.path.isdir(frontend_dist_path):
    # Mount assets folder explicitly if it exists
    assets_dir = os.path.join(frontend_dist_path, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    # Catch-all route to serve the React app (index.html)
    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_frontend(full_path: str):
        # Prevent API routes from being intercepted
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found")
            
        file_path = os.path.join(frontend_dist_path, full_path)
        if os.path.isfile(file_path) and not os.path.isdir(file_path):
            return FileResponse(file_path)
        
        index_file = os.path.join(frontend_dist_path, "index.html")
        if os.path.isfile(index_file):
            return FileResponse(index_file)
        raise HTTPException(status_code=404, detail="Frontend index.html not found")
else:
    print(f"Warning: Frontend dist path {frontend_dist_path} not found. Ensure you have built the frontend.")
