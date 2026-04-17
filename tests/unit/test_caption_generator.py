from app.services.captions.generator import CaptionGenerator


def test_caption_generator_outputs_hashtags():
    result = CaptionGenerator().generate("cyberpunk city", "aesthetic", "prompt", ["x", "instagram"])
    assert "#aiart" in result.hashtags
    assert "cyberpunk" in result.title.lower()
