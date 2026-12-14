import json
import random
import uuid
from datetime import datetime
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(
    title="Makeup Mania API",
    description="Roulette engine for weekly makeup challenges with conditional design spinner & saved looks history",
    version="1.5.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_FILE = Path(__file__).parent / "prompts.json"
SAVED_FILE = Path(__file__).parent / "saved_looks.json"
CUSTOM_FILE = Path(__file__).parent / "custom_prompts.json"

AllCategory = Literal["vibes", "base", "eyes", "design_type", "lips"]
DESIGN_TRIGGER = "Editorial Eye/Face Design"


# --- Pydantic Schemas ---
class EyeDraw(BaseModel):
    design: str
    color_count: int
    color_scheme: str
    has_design: bool
    design_type: str | None = None


class DrawResponse(BaseModel):
    vibe: str
    base: str
    eyes: EyeDraw
    lips: str
    wildcard: str | None = None


class SingleRerollResponse(BaseModel):
    category: AllCategory
    drawn_item: str | EyeDraw


class NewPromptRequest(BaseModel):
    category: AllCategory
    item: str


class UpdatePromptRequest(BaseModel):
    category: AllCategory
    old_item: str
    new_item: str


class DeletePromptRequest(BaseModel):
    category: AllCategory
    item: str


class SaveLookRequest(BaseModel):
    vibe: str
    base: str
    eyes: EyeDraw
    lips: str
    wildcard: str | None = None


class SavedLookEntry(SaveLookRequest):
    id: str
    saved_at: str


# --- File Helper Functions ---
def load_prompts() -> dict:
    with open(DATA_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def save_prompts(data: dict) -> None:
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def load_saved_looks() -> list[dict]:
    if not SAVED_FILE.exists():
        return []
    with open(SAVED_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def save_looks_to_file(looks: list[dict]) -> None:
    with open(SAVED_FILE, "w", encoding="utf-8") as f:
        json.dump(looks, f, indent=2, ensure_ascii=False)

def load_custom_prompts() -> dict:
    if not CUSTOM_FILE.exists():
        return {"vibes": [], "base": [], "eyes": [], "design_type": [], "lips": []}
    with open(CUSTOM_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def save_custom_prompts(data: dict) -> None:
    with open(CUSTOM_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

def roll_eye_challenge(data: dict, fixed_count: int | None = None) -> EyeDraw:
    count = fixed_count if fixed_count in (1, 2, 3) else random.randint(1, 3)
    scheme = random.choice(data["eyeshadow_palettes"][str(count)])
    chosen_eye = random.choice(data["eyes"])

    is_design = chosen_eye == DESIGN_TRIGGER
    chosen_design_type = random.choice(data["design_type"]) if is_design else None

    return EyeDraw(
        design=chosen_eye,
        color_count=count,
        color_scheme=scheme,
        has_design=is_design,
        design_type=chosen_design_type,
    )


# --- Roulette Endpoints ---
@app.get("/")
def root():
    return {"message": "Makeup Mania API is live! Visit /docs to test it."}


@app.get("/api/prompts")
def get_all_prompts():
    """Returns all items currently inside every bowl."""
    return load_prompts()


@app.get("/api/draw", response_model=DrawResponse)
def draw_full_look(include_wildcard: bool = True):
    """Draws 1 random prompt from each of the 4 bowls + conditional design type."""
    data = load_prompts()
    wildcard = None
    if include_wildcard and random.random() < 0.25:
        wildcard = random.choice(data["wildcards"])

    return DrawResponse(
        vibe=random.choice(data["vibes"]),
        base=random.choice(data["base"]),
        eyes=roll_eye_challenge(data),
        lips=random.choice(data["lips"]),
        wildcard=wildcard,
    )


@app.get("/api/draw/eyeshadow-scheme")
def spin_eyeshadow_scheme(
    count: int | None = Query(default=None, ge=1, le=3, description="Optional: force 1, 2, or 3 colors")
):
    """Spins a random eyeshadow color count (1-3) and matching harmonious color scheme."""
    data = load_prompts()
    chosen_count = count if count is not None else random.randint(1, 3)
    return {
        "color_count": chosen_count,
        "color_scheme": random.choice(data["eyeshadow_palettes"][str(chosen_count)]),
    }


@app.get("/api/draw/{category}", response_model=SingleRerollResponse)
def reroll_category(category: AllCategory):
    """Re-rolls one specific bowl."""
    data = load_prompts()
    if category == "eyes":
        return SingleRerollResponse(category="eyes", drawn_item=roll_eye_challenge(data))

    return SingleRerollResponse(
        category=category,
        drawn_item=random.choice(data[category]),
    )


# --- Saved Combinations Endpoints ---
@app.get("/api/saved-looks", response_model=list[SavedLookEntry])
def get_saved_looks():
    """Returns all saved makeup combinations, newest first."""
    return load_saved_looks()


@app.post("/api/saved-looks", response_model=SavedLookEntry, status_code=201)
def save_combination(payload: SaveLookRequest):
    """Saves the current spun combination with an ID and formatted date."""
    looks = load_saved_looks()
    new_entry = SavedLookEntry(
        id=str(uuid.uuid4())[:8],
        saved_at=datetime.now().strftime("%b %d, %Y · %I:%M %p"),
        **payload.model_dump(),
    )
    looks.insert(0, new_entry.model_dump())
    save_looks_to_file(looks)
    return new_entry


@app.delete("/api/saved-looks/{look_id}")
def delete_saved_look(look_id: str):
    """Deletes a past saved combination by ID."""
    looks = load_saved_looks()
    updated = [look for look in looks if look["id"] != look_id]
    if len(updated) == len(looks):
        raise HTTPException(status_code=404, detail="Saved combination not found.")
    save_looks_to_file(updated)
    return {"message": "Saved combination deleted."}

@app.get("/api/custom-prompts")
def get_custom_prompts():
    """Returns only the items manually added by the user per category."""
    return load_custom_prompts()

# --- Bowl Management Endpoints (Add, Edit, Delete) ---
@app.post("/api/prompts", status_code=201)
def add_prompt(payload: NewPromptRequest):
    """Adds a new prompt to the selected bowl."""
    clean_item = payload.item.strip()
    if not clean_item:
        raise HTTPException(status_code=400, detail="Prompt text cannot be empty.")

    data = load_prompts()
    if clean_item in data[payload.category]:
        raise HTTPException(status_code=409, detail="This prompt already exists in that bowl.")

    data[payload.category].append(clean_item)
    save_prompts(data)

    custom = load_custom_prompts()
    if clean_item not in custom[payload.category]:
        custom[payload.category].append(clean_item)
        save_custom_prompts(custom)
    
    return {
        "message": f"Added '{clean_item}' to {payload.category}",
        "category": payload.category,
        "total_in_bowl": len(data[payload.category]),
    }


@app.put("/api/prompts")
def edit_prompt(payload: UpdatePromptRequest):
    """Replaces an existing prompt with updated text inside the selected bowl."""
    clean_new = payload.new_item.strip()
    if not clean_new:
        raise HTTPException(status_code=400, detail="Updated prompt text cannot be empty.")

    data = load_prompts()
    bowl = data[payload.category]

    if payload.old_item not in bowl:
        raise HTTPException(status_code=404, detail="Original prompt not found in that bowl.")
    if clean_new in bowl and clean_new != payload.old_item:
        raise HTTPException(status_code=409, detail="Another prompt with that exact text already exists.")

    index = bowl.index(payload.old_item)
    bowl[index] = clean_new
    save_prompts(data)

    custom = load_custom_prompts()
    if payload.old_item in custom[payload.category]:
        c_idx = custom[payload.category].index(payload.old_item)
        custom[payload.category][c_idx] = clean_new
        save_custom_prompts(custom)

    return {
        "message": f"Updated '{payload.old_item}' to '{clean_new}' in {payload.category}",
        "category": payload.category,
    }


@app.delete("/api/prompts")
def delete_prompt(payload: DeletePromptRequest):
    """Deletes a prompt from the selected bowl (prevents emptying a bowl completely)."""
    data = load_prompts()
    bowl = data[payload.category]

    if payload.item not in bowl:
        raise HTTPException(status_code=404, detail="Prompt not found in that bowl.")
    if len(bowl) <= 1:
        raise HTTPException(status_code=400, detail="Cannot delete the last remaining prompt in a bowl.")

    bowl.remove(payload.item)
    save_prompts(data)

    custom = load_custom_prompts()
    if payload.item in custom[payload.category]:
        custom[payload.category].remove(payload.item)
        save_custom_prompts(custom)

    return {
        "message": f"Deleted '{payload.item}' from {payload.category}",
        "category": payload.category,
        "total_in_bowl": len(bowl),
    }