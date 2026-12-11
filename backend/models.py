"""Tablolar. Her sınıf veritabanında bir tablo."""
from datetime import date as Date, datetime, timezone
from typing import Optional

from sqlmodel import Field, SQLModel


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


class User(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    username: str = Field(index=True, unique=True, max_length=24)
    password_hash: str
    created_at: datetime = Field(default_factory=now_utc)


class Exercise(SQLModel, table=True):
    """Hareket kütüphanesi. user_id boşsa uygulamayla gelen hazır harekettir,
    doluysa o kullanıcının kendi eklediği harekettir (sadece o görür)."""
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str = Field(max_length=60)
    muscle: str = Field(max_length=20)          # Göğüs, Sırt, Omuz, Bacak, Kol, Karın
    equipment: str = Field(default="", max_length=20)
    user_id: Optional[int] = Field(default=None, foreign_key="user.id", index=True)


class Day(SQLModel, table=True):
    """Programdaki bir gün: 'İtme günü', 'Bacak günü' gibi."""
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    name: str = Field(max_length=40)
    position: int = 0


class DayExercise(SQLModel, table=True):
    """Bir günün içindeki hareket ve hedefi (ör. 4 set, 6–8 tekrar)."""
    id: Optional[int] = Field(default=None, primary_key=True)
    day_id: int = Field(foreign_key="day.id", index=True)
    exercise_id: int = Field(foreign_key="exercise.id")
    position: int = 0
    target_sets: int = 3
    target_reps: str = Field(default="8–10", max_length=20)


class SetLog(SQLModel, table=True):
    """Yapılan tek bir set: hangi gün, hangi hareket, kaç kilo, kaç tekrar."""
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    exercise_id: int = Field(foreign_key="exercise.id", index=True)
    day_id: Optional[int] = Field(default=None, foreign_key="day.id")
    date: Date = Field(index=True)
    weight: float = 0          # kg; vücut ağırlığıyla yapılan hareketlerde 0
    reps: int
    created_at: datetime = Field(default_factory=now_utc)
