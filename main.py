import os
import json
import re
import asyncio
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from dotenv import load_dotenv
import httpx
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

# Model used for all Gemini API calls — centralized so it's easy to swap.
# gemini-3.1-flash-lite has the best free-tier quota (1500+ RPD vs 20 RPD for gemini-3.5-flash)
GEMINI_MODEL = "gemini-3.1-flash-lite"

# Required by Wikimedia API policy: https://w.wiki/4wJS
WIKIMEDIA_UA = "TutorX/1.0 (https://github.com/Anmol-06/TutorX; educational platform) python-httpx/0.28"

# Delay between sequential Gemini API calls within a single request to stay
# well within per-minute rate limits (avoids burst-triggering RPM limits).
API_CALL_DELAY_S = 3.0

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
    Call Gemini for syllabus decomposition with one retry on parse failure.
    Uses Pydantic response_schema to enforce strict JSON output.
    """
    last_error = None
    for attempt in range(2):
        try:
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
    """Call Gemini for a single subtopic with one retry on parse failure.
    Uses SubtopicLLMSchema — the lean schema without visual fields."""
    last_error = None
    for attempt in range(2):
        try:
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=SubtopicLLMSchema,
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


class DiagramClassification(BaseModel):
    visual_type: str = Field(description="Must be 'process' (needs flow diagram), 'structural' (needs real image), or 'none'")

def _classify_visual_need(subtopic_title: str, explanation: str) -> str:
    """
    Returns 'process', 'structural', or 'none'.
    Uses keyword matching against the raw LLM response so partial/verbose
    outputs like 'structural (anatomy)' still match correctly.
    """
    prompt = (
        f"Classify this biology subtopic into exactly one category.\n\n"
        f"Categories:\n"
        f"  - process: describes a sequence of steps, a cycle, a pathway, or a flow of events\n"
        f"  - structural: describes physical anatomy, the appearance of a structure, or what something looks like\n"
        f"  - none: conceptual/theoretical content that does not clearly fit either\n\n"
        f"Subtopic: {subtopic_title}\n"
        f"Explanation snippet: {explanation[:800]}\n\n"
        f"Output a JSON object with a single key 'category' whose value is one of: process, structural, none"
    )
    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.1,
            ),
        )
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
    prompt = (
        f"You are an expert diagram designer. Create a Mermaid.js diagram (flowchart TD or LR) illustrating the key steps of this process.\n"
        f"Rules: Max 5-10 nodes, grounded strictly in the explanation below, clear labels.\n"
        f"Subtopic: {subtopic_title}\n\nExplanation:\n{explanation}"
    )
    for attempt in range(2):
        try:
            # We don't use JSON schema here because Mermaid often contains quotes/newlines that break naive JSON encoders.
            # Just ask for raw text and strip fences.
            raw_prompt = prompt + "\n\nOUTPUT ONLY THE MERMAID CODE. NO MARKDOWN FENCES. NO EXPLANATIONS."
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=raw_prompt,
                config=types.GenerateContentConfig(temperature=0.2)
            )
            code = _strip_markdown_fences(response.text)
            if "graph" in code or "flowchart" in code or "sequenceDiagram" in code:
                return code
        except Exception:
            if attempt == 0:
                continue
    return None

class ImageRelevance(BaseModel):
    score: int = Field(description="Relevance score from 1 to 10")

async def _find_reference_image(subtopic_title: str) -> dict | None:
    # 1. Generate an optimized search query
    # Subtopic titles can be long (e.g., "Chloroplast Structure and Pigments").
    # We use a fast LLM call to extract the core 1-3 word noun phrase for the search.
    query_prompt = (
        f"Extract the core 1-3 word noun phrase from this biology subtopic for an image search. "
        f"Subtopic: '{subtopic_title}'. Output ONLY the search terms, no quotes, no extra text."
    )
    import asyncio
    try:
        loop = asyncio.get_event_loop()
        query_resp = await loop.run_in_executor(None, lambda: client.models.generate_content(
            model=GEMINI_MODEL,
            contents=query_prompt,
            config=types.GenerateContentConfig(temperature=0.1)
        ))
        core_term = query_resp.text.strip().strip("'\"")
    except Exception:
        core_term = " ".join(subtopic_title.split()[:2])  # fallback
        
    await asyncio.sleep(API_CALL_DELAY_S)

    # 2. Search Wikimedia API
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

    search_query = f"{core_term} diagram OR {core_term} structure"
    print(f"  [IMAGE SEARCH] Extracted core term: '{core_term}' -> Query: '{search_query}'")
    candidates = await fetch_candidates(search_query)

    if len(candidates) < 3:
        fallback_term = core_term.split()[0]
        fallback_query = f"{fallback_term} diagram OR {fallback_term} structure"
        print(f"  [IMAGE SEARCH] Few candidates. Falling back to: '{fallback_query}'")
        candidates = await fetch_candidates(fallback_query)

    print(f"\n[IMAGE SEARCH] Subtopic: '{subtopic_title}' — Found {len(candidates)} Wikimedia candidates:")
    for i, c in enumerate(candidates):
        print(f"  [{i+1}] {c['title']} | {c['imageUrl']}")

    # 2. Verify with Gemini Vision
    best = None
    for candidate in candidates:
        try:
            async with httpx.AsyncClient(headers={"User-Agent": WIKIMEDIA_UA}) as http_client:
                img_resp = await http_client.get(candidate["imageUrl"], timeout=8.0, follow_redirects=True)
                img_resp.raise_for_status()
                image_bytes = img_resp.content
                if len(image_bytes) < 2000:  # skip trivial/error responses
                    print(f"  [SKIP] '{candidate['title']}' — response too small ({len(image_bytes)} bytes)")
                    continue

            # Detect actual MIME type from content header or URL extension
            content_type = img_resp.headers.get("content-type", "image/jpeg").split(";")[0].strip()
            if content_type not in ("image/jpeg", "image/png", "image/gif", "image/webp"):
                content_type = "image/jpeg"  # safe fallback

            prompt = (
                f"Does this image accurately and clearly depict '{subtopic_title}'? "
                f"Rate its relevance on a scale from 1 to 10, where 10 means a perfect, "
                f"clear, labeled diagram or photo of {subtopic_title}, and 1 means completely wrong subject. "
                f"Output only the JSON."
            )
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=[
                    types.Part.from_bytes(data=image_bytes, mime_type=content_type),
                    prompt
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

                # Call LLM and append result
                # Note: To avoid blocking the async loop, we'd normally run this in a threadpool, 
                # but Gemini API calls are okay to block briefly in this prototype
                import asyncio
                loop = asyncio.get_event_loop()
                section_data = await loop.run_in_executor(None, _call_subtopic_llm, prompt)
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
                        img_data = await _find_reference_image(subtopic)  # has internal per-image delays
                        if img_data:
                            section_data["reference_image"] = img_data
                
                sections.append(section_data)

                # Emit the section as it finishes (now including visuals)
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
