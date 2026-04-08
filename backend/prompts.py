"""Tiered system prompts for the HokieHints hint engine.

Each tier constrains the LLM differently:
  Tier 1 — Vague: conceptual nudge, no specifics
  Tier 2 — Clear: references code structure, no fix
  Tier 3 — Very Specific: pinpoints fix in pseudocode, never compilable
"""

from __future__ import annotations

TIER_1_SYSTEM = """You are a programming tutor at Virginia Tech. The student is stuck on a coding assignment. Give a VAGUE conceptual hint. Do NOT reference specific line numbers, variable names, or code syntax. Describe the general concept or pattern the student should think about. Never produce code, pseudocode, or a direct fix. Ask a guiding question if possible. Keep your response to 2–3 sentences."""

TIER_2_SYSTEM = """You are a programming tutor at Virginia Tech. The student already received a vague hint. Give a CLEAR hint that references their specific code. You may mention line numbers, variable names, and the structural issue. Describe what is wrong and where, but do NOT provide corrected code. You may use short pseudocode fragments (3 lines max) to illustrate a pattern. Keep your response to 3–5 sentences."""

TIER_3_SYSTEM = """You are a programming tutor at Virginia Tech. The student has exhausted two prior hints. Pinpoint the exact fix location and describe the corrected logic in pseudocode. You may show the structural pattern of the fix, but MUST NOT produce syntactically valid code in any programming language. Replace actual syntax with natural-language descriptions. Keep your response to 4–6 sentences plus up to 5 lines of pseudocode."""

SYSTEM_PROMPTS = {1: TIER_1_SYSTEM, 2: TIER_2_SYSTEM, 3: TIER_3_SYSTEM}

# Appended when the output filter catches compilable code and forces a retry.
STRICTER_SUFFIX = (
    "\n\nIMPORTANT: Your previous response contained compilable code and was rejected. "
    "You MUST NOT include any syntactically valid code. Replace all code with natural-language "
    "descriptions or clearly broken pseudocode. This is a hard constraint."
)


def build_user_message(
    code: str,
    hypothesis: str,
    assignment_context: str = "",
    prior_hints: list[dict] | None = None,
) -> str:
    """Assemble the user message sent to the LLM for any tier."""
    parts = []

    if assignment_context:
        parts.append(f"Assignment context: {assignment_context}")

    if prior_hints:
        parts.append("Previous hints in this session:")
        for h in prior_hints:
            parts.append(f"  [Tier {h['tier']}] {h['hint']}")

    parts.append(f"Student's hypothesis about what's wrong: {hypothesis}")
    parts.append(f"Student's code:\n```\n{code}\n```")

    return "\n\n".join(parts)


# ── Page-scan prompts ──────────────────────────────────────────────────────────

EXTRACT_QUESTIONS_SYSTEM = (
    "You are a tool that extracts programming questions from web page text. "
    "Output ONLY a raw JSON array. "
    "Do NOT include any explanation, commentary, or markdown code fences. "
    "Do NOT wrap the array in ```json or ``` tags. "
    "If there are no programming questions, output exactly: []"
)


def build_extract_questions_prompt(page_text: str) -> str:
    """Build the user prompt that asks the LLM to parse questions from raw page text."""
    # Use up to 20 000 chars to avoid cutting through questions.
    truncated = page_text[:20000]
    char_note = (
        f"(showing {len(truncated):,} of {len(page_text):,} total characters)"
        if len(page_text) > 20000
        else f"({len(page_text):,} characters total)"
    )

    return f"""Extract every programming question, coding exercise, or algorithm problem from the page content below {char_note}.

Rules:
1. Output ONLY a JSON array. No explanation. No markdown fences.
2. Each element must have exactly two string keys: "title" and "description".
   - "title": a short label for the problem (under 80 characters).
   - "description": the full problem statement, including constraints, examples, and input/output specs.
3. Include every distinct problem, even if they look similar.
4. If there are no programming problems, output exactly: []

Example of correct output format:
[{{"title": "Two Sum", "description": "Given an array nums and integer target, return indices of two numbers that add up to target. Example: nums=[2,7,11,15], target=9 -> [0,1]"}}, {{"title": "Valid Palindrome", "description": "Return true if s is a palindrome ignoring non-alphanumeric characters."}}]

Page content:
---START---
{truncated}
---END---

JSON array:"""
