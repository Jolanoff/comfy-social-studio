from dataclasses import dataclass


@dataclass
class CaptionPackage:
    title: str
    caption: str
    hashtags: str


class CaptionGenerator:
    def generate(self, theme: str, tone: str, prompt: str, platforms: list[str]) -> CaptionPackage:
        title = f"{theme.title()} | {tone.title()} Draft"
        caption = (
            f"A {tone} concept built around {theme}. Generated from a ComfyUI workflow and prepared as a draft for "
            f"{', '.join(platforms)}. Visual direction: {prompt[:180]}"
        )
        hashtags = " ".join(
            [
                "#aiart",
                f"#{theme.lower().replace(' ', '')}",
                f"#{tone.lower().replace(' ', '')}",
                "#comfyui",
                "#draftpost",
            ]
        )
        return CaptionPackage(title=title, caption=caption, hashtags=hashtags)
