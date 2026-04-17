from app.services.prompts.engine import PromptEngine


def test_prompt_engine_enhances_prompt():
    result = PromptEngine().build("cyberpunk city", None, True)
    assert "cyberpunk city" in result.enhanced_prompt
    assert result.source == "ai-template"
