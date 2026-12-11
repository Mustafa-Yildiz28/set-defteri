"""Uygulamanın bütün API uçları (/api/...)."""
import re
from collections import OrderedDict
from datetime import date, datetime
from typing import Annotated, Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlmodel import Session, col, delete, func, or_, select

from .db import get_session
from .models import Day, DayExercise, Exercise, SetLog, User
from .security import create_token, hash_password, read_token, verify_password

router = APIRouter(prefix="/api")
TZ = ZoneInfo("Europe/Istanbul")
DB = Annotated[Session, Depends(get_session)]


def today() -> date:
    """Salon İstanbul saatinde; gece 00:30'da yapılan set 'bugün' sayılmasın diye
    sunucunun saatine değil Türkiye saatine bakıyoruz."""
    return datetime.now(TZ).date()


# ---------------------------------------------------------------- giriş / kayıt

USERNAME_RE = re.compile(r"^[a-z0-9_.]{3,24}$")


class Credentials(BaseModel):
    username: str
    password: str


def current_user(session: DB, authorization: Annotated[Optional[str], Header()] = None) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Giriş yapmalısın.")
    user_id = read_token(authorization.removeprefix("Bearer ").strip())
    user = session.get(User, user_id) if user_id else None
    if not user:
        raise HTTPException(401, "Oturumun düştü, tekrar giriş yap.")
    return user


Me = Annotated[User, Depends(current_user)]


@router.post("/auth/register")
def register(body: Credentials, session: DB):
    username = body.username.strip().lower()
    if not USERNAME_RE.match(username):
        raise HTTPException(400, "Kullanıcı adı 3–24 karakter olmalı: küçük harf, rakam, _ veya .")
    if len(body.password) < 6:
        raise HTTPException(400, "Şifre en az 6 karakter olmalı.")
    if session.exec(select(User).where(User.username == username)).first():
        raise HTTPException(409, "Bu kullanıcı adı alınmış.")
    user = User(username=username, password_hash=hash_password(body.password))
    session.add(user)
    session.commit()
    session.refresh(user)
    return {"token": create_token(user.id), "username": user.username}


@router.post("/auth/login")
def login(body: Credentials, session: DB):
    user = session.exec(select(User).where(User.username == body.username.strip().lower())).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Kullanıcı adı ya da şifre yanlış.")
    return {"token": create_token(user.id), "username": user.username}


@router.get("/me")
def me(user: Me):
    return {"username": user.username}


# ---------------------------------------------------------------- hareketler

class NewExercise(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    muscle: str = Field(min_length=2, max_length=20)


def visible_exercise(session: Session, user: User, exercise_id: int) -> Exercise:
    ex = session.get(Exercise, exercise_id)
    if not ex or (ex.user_id is not None and ex.user_id != user.id):
        raise HTTPException(404, "Hareket bulunamadı.")
    return ex


@router.get("/exercises")
def list_exercises(user: Me, session: DB, q: str = "", muscle: str = ""):
    stmt = select(Exercise).where(or_(Exercise.user_id.is_(None), Exercise.user_id == user.id))
    if muscle:
        stmt = stmt.where(Exercise.muscle == muscle)
    items = session.exec(stmt.order_by(Exercise.muscle, Exercise.name)).all()
    if q:
        needle = q.strip().casefold()
        items = [e for e in items if needle in e.name.casefold()]
    return [{"id": e.id, "name": e.name, "muscle": e.muscle, "equipment": e.equipment,
             "custom": e.user_id is not None} for e in items]


@router.post("/exercises")
def add_exercise(body: NewExercise, user: Me, session: DB):
    ex = Exercise(name=body.name.strip(), muscle=body.muscle.strip(), equipment="", user_id=user.id)
    session.add(ex)
    session.commit()
    session.refresh(ex)
    return {"id": ex.id, "name": ex.name, "muscle": ex.muscle, "equipment": "", "custom": True}


# ---------------------------------------------------------------- program (günler)

class DayIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)


class DayExerciseIn(BaseModel):
    exercise_id: int
    target_sets: int = Field(default=3, ge=1, le=10)
    target_reps: str = Field(default="8–10", max_length=20)


class DayExerciseUpdate(BaseModel):
    target_sets: Optional[int] = Field(default=None, ge=1, le=10)
    target_reps: Optional[str] = Field(default=None, max_length=20)


class Move(BaseModel):
    direction: str  # "up" ya da "down"


def own_day(session: Session, user: User, day_id: int) -> Day:
    day = session.get(Day, day_id)
    if not day or day.user_id != user.id:
        raise HTTPException(404, "Gün bulunamadı.")
    return day


def own_day_exercise(session: Session, user: User, de_id: int) -> DayExercise:
    de = session.get(DayExercise, de_id)
    if not de:
        raise HTTPException(404, "Kayıt bulunamadı.")
    own_day(session, user, de.day_id)
    return de


def day_items(session: Session, day: Day) -> list[tuple[DayExercise, Exercise]]:
    rows = session.exec(
        select(DayExercise, Exercise)
        .join(Exercise, Exercise.id == DayExercise.exercise_id)
        .where(DayExercise.day_id == day.id)
        .order_by(DayExercise.position, DayExercise.id)
    ).all()
    return list(rows)


def day_json(session: Session, day: Day) -> dict:
    return {
        "id": day.id,
        "name": day.name,
        "exercises": [
            {"id": de.id, "exercise_id": ex.id, "name": ex.name, "muscle": ex.muscle,
             "target_sets": de.target_sets, "target_reps": de.target_reps}
            for de, ex in day_items(session, day)
        ],
    }


@router.get("/days")
def list_days(user: Me, session: DB):
    days = session.exec(select(Day).where(Day.user_id == user.id).order_by(Day.position, Day.id)).all()
    return [day_json(session, d) for d in days]


@router.post("/days")
def add_day(body: DayIn, user: Me, session: DB):
    count = session.exec(select(func.count()).select_from(Day).where(Day.user_id == user.id)).one()
    day = Day(user_id=user.id, name=body.name.strip(), position=count)
    session.add(day)
    session.commit()
    session.refresh(day)
    return day_json(session, day)


@router.patch("/days/{day_id}")
def rename_day(day_id: int, body: DayIn, user: Me, session: DB):
    day = own_day(session, user, day_id)
    day.name = body.name.strip()
    session.add(day)
    session.commit()
    return day_json(session, day)


@router.delete("/days/{day_id}")
def delete_day(day_id: int, user: Me, session: DB):
    day = own_day(session, user, day_id)
    # Geçmiş setler silinmez; sadece "hangi gündü" bilgisi boşalır.
    for s in session.exec(select(SetLog).where(SetLog.day_id == day.id)).all():
        s.day_id = None
        session.add(s)
    session.exec(delete(DayExercise).where(DayExercise.day_id == day.id))
    session.delete(day)
    session.commit()
    return {"ok": True}


@router.post("/days/{day_id}/exercises")
def add_day_exercise(day_id: int, body: DayExerciseIn, user: Me, session: DB):
    day = own_day(session, user, day_id)
    visible_exercise(session, user, body.exercise_id)
    count = session.exec(
        select(func.count()).select_from(DayExercise).where(DayExercise.day_id == day.id)
    ).one()
    session.add(DayExercise(day_id=day.id, exercise_id=body.exercise_id, position=count,
                            target_sets=body.target_sets, target_reps=body.target_reps.strip() or "8–10"))
    session.commit()
    return day_json(session, day)


@router.patch("/day-exercises/{de_id}")
def update_day_exercise(de_id: int, body: DayExerciseUpdate, user: Me, session: DB):
    de = own_day_exercise(session, user, de_id)
    if body.target_sets is not None:
        de.target_sets = body.target_sets
    if body.target_reps is not None:
        de.target_reps = body.target_reps.strip() or de.target_reps
    session.add(de)
    session.commit()
    return day_json(session, session.get(Day, de.day_id))


@router.post("/day-exercises/{de_id}/move")
def move_day_exercise(de_id: int, body: Move, user: Me, session: DB):
    de = own_day_exercise(session, user, de_id)
    day = session.get(Day, de.day_id)
    items = [d for d, _ in day_items(session, day)]
    i = next(k for k, d in enumerate(items) if d.id == de.id)
    j = i - 1 if body.direction == "up" else i + 1
    if 0 <= j < len(items):
        items[i], items[j] = items[j], items[i]
    for pos, d in enumerate(items):
        d.position = pos
        session.add(d)
    session.commit()
    return day_json(session, day)


@router.delete("/day-exercises/{de_id}")
def delete_day_exercise(de_id: int, user: Me, session: DB):
    de = own_day_exercise(session, user, de_id)
    day = session.get(Day, de.day_id)
    session.delete(de)
    session.commit()
    return day_json(session, day)


# ---------------------------------------------------------------- set kayıtları

class SetIn(BaseModel):
    exercise_id: int
    weight: float = Field(ge=0, le=1000)
    reps: int = Field(ge=1, le=200)
    day_id: Optional[int] = None


class SetUpdate(BaseModel):
    weight: Optional[float] = Field(default=None, ge=0, le=1000)
    reps: Optional[int] = Field(default=None, ge=1, le=200)


def set_json(s: SetLog) -> dict:
    return {"id": s.id, "weight": s.weight, "reps": s.reps, "date": s.date.isoformat()}


def sets_on(session: Session, user: User, exercise_id: int, day: date) -> list[SetLog]:
    return list(session.exec(
        select(SetLog)
        .where(SetLog.user_id == user.id, SetLog.exercise_id == exercise_id, SetLog.date == day)
        .order_by(SetLog.created_at, SetLog.id)
    ).all())


def last_session(session: Session, user: User, exercise_id: int, before: date) -> Optional[dict]:
    """Bu hareketin bugünden önceki son antrenmanı ve o gün yapılan setler."""
    last_date = session.exec(
        select(func.max(SetLog.date))
        .where(SetLog.user_id == user.id, SetLog.exercise_id == exercise_id, SetLog.date < before)
    ).one()
    if not last_date:
        return None
    return {"date": last_date.isoformat(),
            "sets": [set_json(s) for s in sets_on(session, user, exercise_id, last_date)]}


def exercise_state(session: Session, user: User, exercise_id: int) -> dict:
    t = today()
    return {"today": [set_json(s) for s in sets_on(session, user, exercise_id, t)],
            "last": last_session(session, user, exercise_id, t)}


@router.get("/days/{day_id}/today")
def day_today(day_id: int, user: Me, session: DB):
    """'Bugün' ekranı: günün hareketleri + bugün yapılanlar + geçen seferki setler."""
    day = own_day(session, user, day_id)
    items = []
    for de, ex in day_items(session, day):
        items.append({
            "day_exercise_id": de.id, "exercise_id": ex.id, "name": ex.name, "muscle": ex.muscle,
            "target_sets": de.target_sets, "target_reps": de.target_reps,
            **exercise_state(session, user, ex.id),
        })
    return {"id": day.id, "name": day.name, "date": today().isoformat(), "items": items}


@router.get("/exercises/{exercise_id}/today")
def exercise_today(exercise_id: int, user: Me, session: DB):
    ex = visible_exercise(session, user, exercise_id)
    return {"exercise_id": ex.id, "name": ex.name, **exercise_state(session, user, ex.id)}


@router.post("/sets")
def add_set(body: SetIn, user: Me, session: DB):
    visible_exercise(session, user, body.exercise_id)
    if body.day_id is not None:
        own_day(session, user, body.day_id)
    s = SetLog(user_id=user.id, exercise_id=body.exercise_id, day_id=body.day_id,
               date=today(), weight=round(body.weight, 2), reps=body.reps)
    session.add(s)
    session.commit()
    return exercise_state(session, user, body.exercise_id)


def own_set(session: Session, user: User, set_id: int) -> SetLog:
    s = session.get(SetLog, set_id)
    if not s or s.user_id != user.id:
        raise HTTPException(404, "Set bulunamadı.")
    return s


@router.patch("/sets/{set_id}")
def update_set(set_id: int, body: SetUpdate, user: Me, session: DB):
    s = own_set(session, user, set_id)
    if body.weight is not None:
        s.weight = round(body.weight, 2)
    if body.reps is not None:
        s.reps = body.reps
    session.add(s)
    session.commit()
    return exercise_state(session, user, s.exercise_id)


@router.delete("/sets/{set_id}")
def delete_set(set_id: int, user: Me, session: DB):
    s = own_set(session, user, set_id)
    exercise_id = s.exercise_id
    session.delete(s)
    session.commit()
    return exercise_state(session, user, exercise_id)


# ---------------------------------------------------------------- geçmiş

@router.get("/history")
def history_overview(user: Me, session: DB):
    """Kaydı olan hareketler, en son yapılana göre sıralı."""
    rows = session.exec(
        select(Exercise.id, Exercise.name, Exercise.muscle, func.max(SetLog.date), func.count(col(SetLog.id)))
        .join(SetLog, SetLog.exercise_id == Exercise.id)
        .where(SetLog.user_id == user.id)
        .group_by(Exercise.id, Exercise.name, Exercise.muscle)
        .order_by(func.max(SetLog.date).desc(), Exercise.name)
    ).all()
    return [{"exercise_id": r[0], "name": r[1], "muscle": r[2], "last_date": r[3].isoformat(),
             "set_count": r[4]} for r in rows]


@router.get("/exercises/{exercise_id}/history")
def exercise_history(exercise_id: int, user: Me, session: DB, limit: int = Query(12, ge=1, le=60)):
    ex = visible_exercise(session, user, exercise_id)
    all_sets = session.exec(
        select(SetLog)
        .where(SetLog.user_id == user.id, SetLog.exercise_id == ex.id)
        .order_by(SetLog.date.desc(), SetLog.created_at, SetLog.id)
    ).all()
    by_date: "OrderedDict[date, list[SetLog]]" = OrderedDict()
    for s in all_sets:
        by_date.setdefault(s.date, []).append(s)

    best = None
    for s in all_sets:
        if best is None or (s.weight, s.reps) > (best.weight, best.reps):
            best = s

    sessions = []
    for d, sets in list(by_date.items())[:limit]:
        top = max(sets, key=lambda s: (s.weight, s.reps))
        sessions.append({
            "date": d.isoformat(),
            "sets": [set_json(s) for s in sets],
            "top": {"weight": top.weight, "reps": top.reps},
            "volume": round(sum(s.weight * s.reps for s in sets), 1),
        })
    return {
        "exercise_id": ex.id, "name": ex.name, "muscle": ex.muscle,
        "best": ({"weight": best.weight, "reps": best.reps, "date": best.date.isoformat()} if best else None),
        "sessions": sessions,
    }
