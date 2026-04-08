"""Seed the database with a sample assignment for local testing."""

from database import SessionLocal, Base, engine
from models import Assignment

Base.metadata.create_all(bind=engine)

db = SessionLocal()

if db.query(Assignment).count() == 0:
    sample = Assignment(
        name="Two Sum (LeetCode Easy)",
        description="Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
        instructor_context="This assignment focuses on hash maps and time complexity. Students should think about how to avoid the brute-force O(n^2) nested loop approach.",
        max_hints_per_student=10,
        tier2_cooldown=300,
        tier3_cooldown=480,
        tiers_enabled="1,2,3",
    )
    db.add(sample)
    db.commit()
    print(f"Seeded assignment: {sample.name} (id={sample.id})")
else:
    print("Database already seeded.")

db.close()
