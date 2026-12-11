"""Veritabanı bağlantısı.

Yerelde (kendi bilgisayarında) DATABASE_URL yoksa setdefteri.db adlı bir SQLite
dosyası kullanılır. Vercel'de Neon gibi bir Postgres bağlarsın, DATABASE_URL
otomatik gelir.
"""
import os

from sqlalchemy.pool import NullPool
from sqlmodel import Session, create_engine


def _database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        return "sqlite:///./setdefteri.db"
    # Neon / Vercel "postgres://..." verir; SQLAlchemy psycopg sürücüsünü ister.
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DATABASE_URL = _database_url()

if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
else:
    # Sunucusuz ortamda her istek kısa sürer; havuz tutmak yerine her seferinde
    # bağlanıp bırakıyoruz (Neon'un kendi havuzu zaten var).
    engine = create_engine(DATABASE_URL, poolclass=NullPool, pool_pre_ping=True)


def get_session():
    with Session(engine) as session:
        yield session
