from datetime import datetime
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler

from app.core.config import settings


class DraftScheduler:
    def __init__(self):
        self.scheduler = BackgroundScheduler(timezone=ZoneInfo(settings.scheduler_timezone))
        self.started = False

    def start(self):
        if not self.started:
            self.scheduler.start()
            self.started = True

    def schedule_marker(self, draft_id: int, run_at: datetime):
        self.start()
        self.scheduler.add_job(lambda: print(f"Draft {draft_id} due for review/post preparation"), "date", run_date=run_at, id=f"draft-{draft_id}", replace_existing=True)


draft_scheduler = DraftScheduler()
