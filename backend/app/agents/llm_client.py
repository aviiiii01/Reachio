"""Unified LLM client supporting Gemini and OpenAI."""

import json
import re
from typing import Any, Dict

from app.config import settings


def has_llm_key() -> bool:
    """Return True if an API key is configured for the active LLM provider."""
    if settings.llm_provider.lower() == "openai":
        return bool(settings.openai_api_key and "your_" not in settings.openai_api_key)
    return bool(settings.gemini_api_key and "your_" not in settings.gemini_api_key)


def generate_json(prompt: str) -> Dict[str, Any]:
    """Call the configured LLM and parse a JSON object from its response."""
    provider = settings.llm_provider.lower()

    if provider == "openai":
        from openai import OpenAI

        client = OpenAI(api_key=settings.openai_api_key)
        response = client.chat.completions.create(
            model=settings.openai_model,
            messages=[
                {"role": "system", "content": "Return valid JSON only."},
                {"role": "user", "content": prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.3,
        )
        raw = response.choices[0].message.content or "{}"
        return _extract_json(raw)

    # Default: Gemini
    from google import genai
    from google.genai import types

    client = genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(api_version="v1beta"),
    )
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.3,
        ),
    )
    return _extract_json(response.text or "{}")


def _extract_json(raw_text: str) -> Dict[str, Any]:
    """Safely extract a JSON object even if wrapped in markdown fences."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    return json.loads(cleaned)
