from datetime import datetime, timezone
import logging
from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import select

from app.database import get_session_factory
from app.models import Reminder

logger = logging.getLogger(__name__)
_scheduler: BackgroundScheduler | None = None


def check_due_reminders() -> None:
    """Periodic job that marks reminders whose HH:MM window matches local time."""
    factory = get_session_factory()
    if factory is None:
        return

    now_local = datetime.now()
    now_hhmm = now_local.strftime("%H:%M")
    today_date = now_local.date()

    db = factory()
    try:
        reminders = list(
            db.execute(
                select(Reminder)
                .where(Reminder.is_active.is_(True))
                .where(Reminder.scheduled_time == now_hhmm)
            )
            .scalars()
            .all()
        )
        for rem in reminders:
            if rem.last_triggered_at and rem.last_triggered_at.date() == today_date:
                continue
            rem.last_triggered_at = datetime.now(timezone.utc)
            logger.info("Reminder due for senior %s: %s (%s)", rem.senior_id, rem.title, rem.category)
        db.commit()
    except Exception as exc:
        logger.warning("Reminder scheduler tick skipped: %s", exc)
    finally:
        db.close()


def start_scheduler() -> None:
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        return
    _scheduler = BackgroundScheduler()
    _scheduler.add_job(check_due_reminders, "interval", seconds=45, id="milo_reminders", replace_existing=True)
    _scheduler.start()
    logger.info("APScheduler started for MILO reminders.")


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        _scheduler.shutdown(wait=False)
        _scheduler = None
