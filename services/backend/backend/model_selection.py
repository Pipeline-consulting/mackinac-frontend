import os
from typing import Optional

from fastapi import HTTPException

DEFAULT_OPENAI_MODEL = "openai/gpt-4.1"
DEFAULT_OPENAI_MODELS = [
    "openai/gpt-4.1",
    "openai/gpt-4o",
    "openai/gpt-4o-mini",
]
DEFAULT_GROQ_MODELS = [
    "groq/llama-3.3-70b-versatile",
    "groq/llama-3.1-8b-instant",
    "groq/meta-llama/llama-4-scout-17b-16e-instruct",
    "groq/meta-llama/llama-4-maverick-17b-128e-instruct",
    "groq/qwen/qwen3-32b",
    "groq/openai/gpt-oss-20b",
    "groq/openai/gpt-oss-120b",
    "groq/openai/gpt-oss-safeguard-20b",
]


def get_default_openai_model() -> str:
    return os.getenv("LLM_MODEL", DEFAULT_OPENAI_MODEL)


def normalize_chat_model_name(model_name: Optional[str]) -> str:
    normalized = (model_name or get_default_openai_model()).strip()
    if not normalized:
        normalized = get_default_openai_model()

    # Allow plain OpenAI model aliases like `gpt-4.1`.
    if "/" not in normalized:
        return f"openai/{normalized}"

    return normalized


def create_lm(**kwargs):
    import dspy

    return dspy.LM(**kwargs)


def build_dspy_lm_for_model(model_name: Optional[str], logger=None):
    normalized_model = normalize_chat_model_name(model_name)

    if logger:
        logger.info("🔧 build_dspy_lm_for_model: normalized_model='%s'", normalized_model)

    if normalized_model.startswith("groq/"):
        groq_api_key = os.getenv("GROQ_API_KEY")
        if not groq_api_key:
            raise HTTPException(
                status_code=500,
                detail="GROQ_API_KEY is not configured for Groq model requests.",
            )
        return create_lm(
            model=normalized_model,
            api_key=groq_api_key,
            cache=False,
            temperature=0.7,
            max_tokens=8000,
        )

    if normalized_model.startswith("openai/"):
        openai_api_key = os.getenv("OPENAI_API_KEY")
        if not openai_api_key:
            raise HTTPException(
                status_code=500,
                detail="OPENAI_API_KEY is not configured for OpenAI model requests.",
            )
        return create_lm(
            model=normalized_model,
            api_key=openai_api_key,
            cache=False,
            temperature=1.0,
            max_tokens=16000,
        )

    raise HTTPException(
        status_code=400,
        detail=(
            f"Unsupported model '{normalized_model}'. "
            "Use an OpenAI model (openai/...) or a Groq model (groq/...)."
        ),
    )
