"""Unified LLM client supporting DeepInfra (OpenAI-compatible) and OpenAI."""

import json
import logging
import re
import time
from typing import Any, Dict

from app.config import settings

logger = logging.getLogger("llm_client")


def has_llm_key() -> bool:
    """Return True if an API key is configured for the active LLM provider."""
    provider = settings.llm_provider.lower()
    if provider == "deepinfra":
        return bool(settings.deepinfra_api_key and "your_" not in settings.deepinfra_api_key)
    if provider == "openai":
        return bool(settings.openai_api_key and "your_" not in settings.openai_api_key)
    # Old direct Gemini check (commented out)
    # return bool(settings.gemini_api_key and "your_" not in settings.gemini_api_key)
    return bool(settings.deepinfra_api_key and "your_" not in settings.deepinfra_api_key)


def generate_json(prompt: str) -> Dict[str, Any]:
    """Call the configured LLM and parse a JSON object from its response."""
    provider = settings.llm_provider.lower()
    model_name = (
        settings.llm_model if provider == "deepinfra"
        else settings.openai_model
    )
    logger.debug(
        "LLM call — provider=%s, model=%s, prompt_len=%d chars",
        provider,
        model_name,
        len(prompt),
    )
    t0 = time.monotonic()

    if provider == "deepinfra":
        from openai import OpenAI

        client = OpenAI(
            api_key=settings.deepinfra_api_key,
            base_url=settings.deepinfra_base_url,
        )
        messages = [
            {
                "role": "system",
                "content": "You are a precise assistant. Return a valid JSON object only, with no extra commentary.",
            },
            {"role": "user", "content": prompt},
        ]
        try:
            response = client.chat.completions.create(
                model=settings.llm_model,
                messages=messages,
                response_format={"type": "json_object"},
                temperature=0.3,
            )
        except Exception as exc:
            logger.debug("Retrying DeepInfra call without response_format (%s)", exc)
            response = client.chat.completions.create(
                model=settings.llm_model,
                messages=messages,
                temperature=0.3,
            )
        raw = response.choices[0].message.content or "{}"
        result = _extract_json(raw)
        logger.info(
            "DeepInfra (%s) response received in %.2fs — keys=%s",
            settings.llm_model,
            time.monotonic() - t0,
            list(result.keys()),
        )
        return result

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
        result = _extract_json(raw)
        logger.info("OpenAI response received in %.2fs — keys=%s", time.monotonic() - t0, list(result.keys()))
        return result

    # Old direct Gemini SDK code (commented out — replaced by DeepInfra)
    # from google import genai
    # from google.genai import types
    #
    # client = genai.Client(
    #     api_key=settings.gemini_api_key,
    #     http_options=types.HttpOptions(api_version="v1beta"),
    # )
    # response = client.models.generate_content(
    #     model=settings.gemini_model,
    #     contents=prompt,
    #     config=types.GenerateContentConfig(
    #         response_mime_type="application/json",
    #         temperature=0.3,
    #     ),
    # )
    # result = _extract_json(response.text or "{}")
    # logger.info("Gemini response received in %.2fs — keys=%s", time.monotonic() - t0, list(result.keys()))
    # return result

    raise RuntimeError(f"Unsupported LLM_PROVIDER: {settings.llm_provider}")


def _extract_json(raw_text: str) -> Dict[str, Any]:
    """Safely extract a JSON object even if wrapped in markdown fences."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    parsed = json.loads(cleaned)
    logger.debug("JSON parsed successfully — top-level keys: %s", list(parsed.keys()))
    return parsed
