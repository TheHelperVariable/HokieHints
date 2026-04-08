"""Client for VT ARC LLM API (OpenAI-compatible)."""

from __future__ import annotations

import logging

import httpx

import debug_relay
from config import settings
from filters import contains_compilable_code
from prompts import (
    EXTRACT_QUESTIONS_SYSTEM,
    STRICTER_SUFFIX,
    SYSTEM_PROMPTS,
    build_extract_questions_prompt,
    build_user_message,
)

logger = logging.getLogger(__name__)


async def generate_hint(
    tier: int,
    code: str,
    hypothesis: str,
    assignment_context: str = "",
    prior_hints: list[dict] | None = None,
    max_retries: int = 2,
) -> tuple[str, bool]:
    """Generate a hint at the given tier. Returns (hint_text, was_filtered)."""
    system_prompt = SYSTEM_PROMPTS[tier]
    user_message = build_user_message(code, hypothesis, assignment_context, prior_hints)

    was_filtered = False

    for attempt in range(max_retries + 1):
        prompt = system_prompt if attempt == 0 else system_prompt + STRICTER_SUFFIX

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    f"{settings.arc_api_base}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {settings.arc_api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": settings.arc_model,
                        "messages": [
                            {"role": "system", "content": prompt},
                            {"role": "user", "content": user_message},
                        ],
                        "temperature": 0.7,
                        "max_tokens": 512,
                    },
                )
                response.raise_for_status()
                data = response.json()
        except httpx.ConnectError:
            raise RuntimeError("Cannot reach ARC LLM API — check arc_api_base")
        except httpx.HTTPStatusError as e:
            logger.error("ARC API returned %s: %s", e.response.status_code, e.response.text)
            raise RuntimeError(f"ARC LLM API error: {e.response.status_code}")

        hint_text = data["choices"][0]["message"]["content"].strip()

        if not contains_compilable_code(hint_text):
            return hint_text, was_filtered

        was_filtered = True
        # Loop to retry with stricter prompt

    # If all retries still contain code, return the last attempt with a warning
    return hint_text, True


async def extract_questions(page_text: str) -> list[dict]:
    """Call the LLM to extract programming questions from raw page text.

    Returns a list of {"title": str, "description": str} dicts.
    All intermediate observables are stored in debug_relay for inspection.
    """
    import json
    import re

    prompt = build_extract_questions_prompt(page_text)

    # ── Record what we're sending ──────────────────────────────────────────
    debug_relay.record(
        page_text_total_chars=len(page_text),
        page_text_preview=page_text[:600],
        prompt_sent_to_arc=prompt,
        system_prompt=EXTRACT_QUESTIONS_SYSTEM,
        arc_model=settings.arc_model,
        llm_raw_response=None,
        parse_error=None,
        questions_parsed=[],
    )
    logger.info("[debug] extract_questions: page_text=%d chars, truncated_prompt=%d chars",
                len(page_text), len(prompt))

    try:
        async with httpx.AsyncClient(timeout=90.0) as client:
            response = await client.post(
                f"{settings.arc_api_base}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.arc_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.arc_model,
                    "messages": [
                        {"role": "system", "content": EXTRACT_QUESTIONS_SYSTEM},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.1,
                    "max_tokens": 3000,
                },
            )
            response.raise_for_status()
            data = response.json()
    except httpx.ConnectError:
        err = "Cannot reach ARC LLM API — check arc_api_base"
        debug_relay.record(parse_error=err)
        raise RuntimeError(err)
    except httpx.HTTPStatusError as e:
        err = f"ARC LLM API error: {e.response.status_code} — {e.response.text[:200]}"
        logger.error("ARC API returned %s: %s", e.response.status_code, e.response.text)
        debug_relay.record(parse_error=err)
        raise RuntimeError(err)

    raw_content = data["choices"][0]["message"]["content"]
    debug_relay.record(llm_raw_response=raw_content)
    logger.info("[debug] ARC raw response (first 500 chars): %s", raw_content[:500])

    # Strip accidental markdown fences
    content = raw_content.strip()
    content = re.sub(r"^```(?:json)?\s*", "", content, flags=re.MULTILINE)
    content = re.sub(r"\s*```$", "", content, flags=re.MULTILINE)
    content = content.strip()

    # Sometimes ARC prepends a sentence before the JSON — try to isolate the array
    bracket_start = content.find("[")
    bracket_end = content.rfind("]")
    if bracket_start != -1 and bracket_end != -1 and bracket_end > bracket_start:
        content = content[bracket_start : bracket_end + 1]

    try:
        questions = json.loads(content)
        if not isinstance(questions, list):
            debug_relay.record(parse_error=f"LLM returned non-list type: {type(questions).__name__}")
            return []
        valid = [
            {"title": str(q.get("title", ""))[:100], "description": str(q.get("description", ""))}
            for q in questions
            if isinstance(q, dict) and q.get("title") and q.get("description")
        ]
        debug_relay.record(questions_parsed=valid, parse_error=None)
        logger.info("[debug] extract_questions: parsed %d valid question(s)", len(valid))
        return valid
    except (json.JSONDecodeError, TypeError) as exc:
        err_msg = f"JSON parse failed: {exc} | content preview: {content[:400]}"
        logger.error("extract_questions: %s", err_msg)
        debug_relay.record(parse_error=err_msg)
        return []
