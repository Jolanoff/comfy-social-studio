from dataclasses import dataclass


@dataclass
class PromptResult:
    raw_prompt: str
    enhanced_prompt: str
    source: str


class PromptEngine:
    def build(self, theme: str, raw_prompt: str | None, auto_enhance: bool = True) -> PromptResult:
        base = raw_prompt.strip() if raw_prompt else f"Create a striking social-ready image about: {theme}"
        if not auto_enhance:
            return PromptResult(raw_prompt=base, enhanced_prompt=base, source="manual")

        enhanced = (
            f"{base}. Highly detailed, composition-aware, visually distinctive, "
            f"optimized for social media engagement, clean focal point, premium lighting."
        )
        return PromptResult(raw_prompt=base, enhanced_prompt=enhanced, source="ai-template")
