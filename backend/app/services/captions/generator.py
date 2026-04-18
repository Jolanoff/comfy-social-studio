from dataclasses import dataclass


@dataclass
class CaptionPackage:
    title: str
    caption: str
    hashtags: str


class CaptionGenerator:
    def generate(self, theme: str, tone: str, prompt: str, platforms: list[str]) -> CaptionPackage:
        clean_prompt = prompt.strip()
        title = clean_prompt[:80] if clean_prompt else (theme.strip() or 'Untitled draft')
        caption = clean_prompt
        hashtags = ""
        return CaptionPackage(title=title, caption=caption, hashtags=hashtags)
