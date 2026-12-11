import os
import tempfile
from datetime import date, timedelta

os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, select

from backend import api
from backend.db import engine
from backend.main import app
from backend.models import SetLog


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def signup(client, name):
    r = client.post("/api/auth/register", json={"username": name, "password": "gizli123"})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}


def ex_id(client, h, name):
    return next(e["id"] for e in client.get("/api/exercises", headers=h).json() if e["name"] == name)


def test_register_login_rules(client):
    signup(client, "mustafa")
    assert client.post("/api/auth/register", json={"username": "Mustafa", "password": "gizli123"}).status_code == 409
    assert client.post("/api/auth/register", json={"username": "a", "password": "gizli123"}).status_code == 400
    assert client.post("/api/auth/register", json={"username": "ali", "password": "123"}).status_code == 400
    assert client.post("/api/auth/login", json={"username": "MUSTAFA", "password": "gizli123"}).status_code == 200
    assert client.post("/api/auth/login", json={"username": "mustafa", "password": "yanlis"}).status_code == 401
    assert client.get("/api/me").status_code == 401


def test_full_flow_and_last_session(client, monkeypatch):
    h = signup(client, "ahmet")
    bench = ex_id(client, h, "Bench press")
    day = client.post("/api/days", json={"name": "İtme günü"}, headers=h).json()
    day = client.post(f"/api/days/{day['id']}/exercises",
                      json={"exercise_id": bench, "target_sets": 4, "target_reps": "6–8"}, headers=h).json()
    assert day["exercises"][0]["name"] == "Bench press"

    # Geçen hafta
    last_week = date(2026, 12, 3)
    monkeypatch.setattr(api, "today", lambda: last_week)
    for w, r in [(60, 8), (60, 8), (60, 7)]:
        client.post("/api/sets", json={"exercise_id": bench, "weight": w, "reps": r, "day_id": day["id"]}, headers=h)

    # Bugün
    monkeypatch.setattr(api, "today", lambda: last_week + timedelta(days=7))
    state = client.post("/api/sets", json={"exercise_id": bench, "weight": 62.5, "reps": 6, "day_id": day["id"]}, headers=h).json()
    assert [s["reps"] for s in state["last"]["sets"]] == [8, 8, 7]
    assert state["last"]["date"] == "2026-12-03"
    assert state["today"][0]["weight"] == 62.5

    t = client.get(f"/api/days/{day['id']}/today", headers=h).json()
    assert t["items"][0]["last"]["sets"][2]["reps"] == 7

    hist = client.get(f"/api/exercises/{bench}/history", headers=h).json()
    assert hist["best"] == {"weight": 62.5, "reps": 6, "date": "2026-12-10"}
    assert hist["sessions"][1]["volume"] == 60 * 23
    assert client.get("/api/history", headers=h).json()[0]["name"] == "Bench press"

    # düzenle, sil
    sid = state["today"][0]["id"]
    assert client.patch(f"/api/sets/{sid}", json={"reps": 7}, headers=h).json()["today"][0]["reps"] == 7
    assert client.delete(f"/api/sets/{sid}", headers=h).json()["today"] == []


def test_users_cannot_see_each_other(client):
    a = signup(client, "veli")
    b = signup(client, "can")
    squat = ex_id(client, a, "Squat")
    day = client.post("/api/days", json={"name": "Bacak"}, headers=a).json()
    st = client.post("/api/sets", json={"exercise_id": squat, "weight": 80, "reps": 5}, headers=a).json()
    sid = st["today"][0]["id"]
    assert client.get("/api/days", headers=b).json() == []
    assert client.get(f"/api/days/{day['id']}/today", headers=b).status_code == 404
    assert client.delete(f"/api/sets/{sid}", headers=b).status_code == 404
    assert client.get(f"/api/exercises/{squat}/history", headers=b).json()["sessions"] == []
    assert client.post("/api/sets", json={"exercise_id": squat, "weight": 1, "reps": 1, "day_id": day["id"]}, headers=b).status_code == 404
    custom = client.post("/api/exercises", json={"name": "Sled push", "muscle": "Bacak"}, headers=a).json()
    assert all(e["id"] != custom["id"] for e in client.get("/api/exercises", headers=b).json())
    assert client.get(f"/api/exercises/{custom['id']}/today", headers=b).status_code == 404


def test_program_edit_and_delete_day_keeps_sets(client):
    h = signup(client, "zeynep")
    d = client.post("/api/days", json={"name": "Çekme"}, headers=h).json()
    for n in ["Pull-up", "Lat pulldown", "Face pull"]:
        d = client.post(f"/api/days/{d['id']}/exercises", json={"exercise_id": ex_id(client, h, n)}, headers=h).json()
    d = client.post(f"/api/day-exercises/{d['exercises'][2]['id']}/move", json={"direction": "up"}, headers=h).json()
    assert [e["name"] for e in d["exercises"]] == ["Pull-up", "Face pull", "Lat pulldown"]
    d = client.patch(f"/api/day-exercises/{d['exercises'][0]['id']}", json={"target_sets": 5, "target_reps": "maks."}, headers=h).json()
    assert d["exercises"][0]["target_reps"] == "maks."
    client.post("/api/sets", json={"exercise_id": ex_id(client, h, "Pull-up"), "weight": 0, "reps": 10, "day_id": d["id"]}, headers=h)
    assert client.delete(f"/api/days/{d['id']}", headers=h).status_code == 200
    with Session(engine) as s:
        assert len(s.exec(select(SetLog).where(SetLog.reps == 10, SetLog.weight == 0)).all()) == 1
