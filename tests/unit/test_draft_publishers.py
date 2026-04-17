from app.services.publishers.draft_publishers import XDraftPublisher


def test_x_draft_payload():
    payload = XDraftPublisher().build_payload(title="T", caption="C", hashtags="#x", media_path="/tmp/a.png")
    assert payload.platform == "x"
    assert payload.media_path == "/tmp/a.png"
