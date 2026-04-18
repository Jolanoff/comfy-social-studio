from dataclasses import dataclass


@dataclass
class PromptResult:
    raw_prompt: str
    enhanced_prompt: str
    source: str


class PromptEngine:
    def build(self, theme: str, raw_prompt: str | None, auto_enhance: bool = True) -> PromptResult:
        base = raw_prompt.strip() if raw_prompt else theme.strip()
        return PromptResult(raw_prompt=base, enhanced_prompt=base, source="manual")
