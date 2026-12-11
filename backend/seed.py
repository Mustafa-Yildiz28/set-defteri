"""Uygulamayla birlikte gelen hareket listesi."""
from sqlmodel import Session, select

from .models import Exercise

EXERCISES = [
    # (ad, kas grubu, ekipman)
    ("Bench press", "Göğüs", "Barbell"),
    ("Incline bench press", "Göğüs", "Barbell"),
    ("Dumbbell bench press", "Göğüs", "Dambıl"),
    ("Incline dumbbell press", "Göğüs", "Dambıl"),
    ("Dumbbell fly", "Göğüs", "Dambıl"),
    ("Cable crossover", "Göğüs", "Kablo"),
    ("Machine chest press", "Göğüs", "Makine"),
    ("Push-up", "Göğüs", "Vücut"),
    ("Dips", "Göğüs", "Vücut"),
    ("Pull-up", "Sırt", "Vücut"),
    ("Lat pulldown", "Sırt", "Kablo"),
    ("Barbell row", "Sırt", "Barbell"),
    ("One-arm dumbbell row", "Sırt", "Dambıl"),
    ("Seated cable row", "Sırt", "Kablo"),
    ("T-bar row", "Sırt", "Barbell"),
    ("Deadlift", "Sırt", "Barbell"),
    ("Face pull", "Omuz", "Kablo"),
    ("Overhead press", "Omuz", "Barbell"),
    ("Dumbbell shoulder press", "Omuz", "Dambıl"),
    ("Arnold press", "Omuz", "Dambıl"),
    ("Lateral raise", "Omuz", "Dambıl"),
    ("Cable lateral raise", "Omuz", "Kablo"),
    ("Front raise", "Omuz", "Dambıl"),
    ("Reverse fly", "Omuz", "Dambıl"),
    ("Squat", "Bacak", "Barbell"),
    ("Front squat", "Bacak", "Barbell"),
    ("Leg press", "Bacak", "Makine"),
    ("Romanian deadlift", "Bacak", "Barbell"),
    ("Bulgarian split squat", "Bacak", "Dambıl"),
    ("Lunge", "Bacak", "Dambıl"),
    ("Leg extension", "Bacak", "Makine"),
    ("Leg curl", "Bacak", "Makine"),
    ("Hip thrust", "Bacak", "Barbell"),
    ("Calf raise", "Bacak", "Makine"),
    ("Barbell curl", "Kol", "Barbell"),
    ("Dumbbell curl", "Kol", "Dambıl"),
    ("Hammer curl", "Kol", "Dambıl"),
    ("Preacher curl", "Kol", "Makine"),
    ("Cable curl", "Kol", "Kablo"),
    ("Triceps pushdown", "Kol", "Kablo"),
    ("Overhead triceps extension", "Kol", "Kablo"),
    ("Skull crusher", "Kol", "Barbell"),
    ("Close-grip bench press", "Kol", "Barbell"),
    ("Plank", "Karın", "Vücut"),
    ("Crunch", "Karın", "Vücut"),
    ("Hanging leg raise", "Karın", "Vücut"),
    ("Cable crunch", "Karın", "Kablo"),
    ("Ab wheel", "Karın", "Vücut"),
]

# Eskiden Türkçe olan hazır hareket adları -> İngilizce orijinal adları.
# Var olan veritabanlarında bu hareketler yeniden adlandırılır; kimlikleri
# değişmediği için programdaki yerleri ve geçmiş setleri olduğu gibi kalır.
RENAMES = {
    "Eğimli bench press": "Incline bench press",
    "Dambıl press": "Dumbbell bench press",
    "Eğimli dambıl press": "Incline dumbbell press",
    "Dambıl fly": "Dumbbell fly",
    "Chest press makinesi": "Machine chest press",
    "Şınav": "Push-up",
    "Barfiks": "Pull-up",
    "Tek kol dambıl row": "One-arm dumbbell row",
    "Omuz press": "Overhead press",
    "Dambıl omuz press": "Dumbbell shoulder press",
    "Yana açış": "Lateral raise",
    "Kablo yana açış": "Cable lateral raise",
    "Öne kaldırış": "Front raise",
    "Dambıl curl": "Dumbbell curl",
    "Kablo curl": "Cable curl",
    "Mekik": "Crunch",
}


def seed_exercises(session: Session) -> None:
    """Hazır hareketlerden eksik olanları ekler (var olanlara dokunmaz)."""
    builtin = session.exec(select(Exercise).where(Exercise.user_id.is_(None))).all()
    names = {e.name for e in builtin}
    renamed = False
    for ex in builtin:
        new = RENAMES.get(ex.name)
        if new and new not in names:
            names.discard(ex.name)
            names.add(new)
            ex.name = new
            session.add(ex)
            renamed = True
    if renamed:
        session.commit()

    existing = names
    added = False
    for name, muscle, equipment in EXERCISES:
        if name not in existing:
            session.add(Exercise(name=name, muscle=muscle, equipment=equipment))
            added = True
    if added:
        session.commit()
