import base64
import binascii
import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from database.db import get_db
import models.models as models
import schemas.schemas as schemas
from .clinics import IMAGE_TYPES, PHONE_PATTERN, UPLOADS_DIR, normalize_telefon
from .services import bearer_scheme, get_current_clinic_id

router = APIRouter(prefix="/clinics/doctors", tags=["Klinika shifokorlari"])
PHOTOS_DIR = UPLOADS_DIR / "doctors"
MAX_DOCTOR_PHOTO_SIZE = 10 * 1024 * 1024
ALLOWED_WORK_DAYS = ("Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya")
WORK_DAY_LOOKUP = {day.lower(): day for day in ALLOWED_WORK_DAYS}


class PhotoUpload(BaseModel):
    image_base64: str
    content_type: str = "image/jpeg"


def parse_work_days(raw: str | list[str] | None) -> list[str]:
    if not raw:
        return []
    if isinstance(raw, list):
        items = raw
    else:
        try:
            decoded = json.loads(raw)
            items = decoded if isinstance(decoded, list) else str(raw).split(",")
        except (json.JSONDecodeError, TypeError):
            items = str(raw).split(",")
    return [str(item).strip() for item in items if str(item).strip()]


def serialize_work_days(work_days: list[str] | None) -> str | None:
    if not work_days:
        return None
    normalized: list[str] = []
    seen: set[str] = set()
    for raw_day in work_days:
        cleaned = str(raw_day).strip()
        if not cleaned:
            continue
        canonical = WORK_DAY_LOOKUP.get(cleaned.lower())
        if canonical is None:
            raise HTTPException(
                status_code=400,
                detail=f"Noto'g'ri ish kuni: {cleaned}. Ruxsat etilgan: {', '.join(ALLOWED_WORK_DAYS)}",
            )
        if canonical not in seen:
            seen.add(canonical)
            normalized.append(canonical)
    return json.dumps(normalized, ensure_ascii=False) if normalized else None


def to_out(d: models.Doctor) -> schemas.DoctorOut:
    return schemas.DoctorOut(
        id=d.id,
        clinic_id=d.clinic_id,
        name=d.name,
        telefon=d.telefon,
        experience=d.experience,
        photo_url=d.photo_url,
        service_id=d.service_id,
        specialty=d.service.name,
        price=d.service.price,
        work_days=parse_work_days(d.work_days),
        is_active=bool(d.is_active if d.is_active is not None else 1),
    )


@router.post("/upload-photo", summary="Doktor rasmini yuklash")
def upload_doctor_photo(
    data: PhotoUpload,
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
):
    get_current_clinic_id(credentials)
    image_type = IMAGE_TYPES.get(data.content_type)
    if image_type is None:
        raise HTTPException(status_code=400, detail="Faqat rasm fayllarini yuklash mumkin")

    try:
        content = base64.b64decode(data.image_base64.split(",")[-1], validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=400, detail="Rasm ma'lumoti noto'g'ri")

    if len(content) > MAX_DOCTOR_PHOTO_SIZE:
        raise HTTPException(status_code=413, detail="Rasm hajmi 10 MB dan oshmasligi kerak")
    if not image_type[1](content):
        raise HTTPException(status_code=400, detail="Yuklangan fayl haqiqiy rasm emas")

    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{image_type[0]}"
    (PHOTOS_DIR / filename).write_bytes(content)
    return {"photo_url": f"{str(request.base_url).rstrip('/')}/uploads/doctors/{filename}"}


@router.get("/me", response_model=list[schemas.DoctorOut], summary="Klinika shifokorlari")
def get_my_doctors(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    clinic_id = get_current_clinic_id(credentials)
    doctors = (
        db.query(models.Doctor)
        .filter(models.Doctor.clinic_id == clinic_id)
        .order_by(models.Doctor.id.desc())
        .all()
    )
    return [to_out(d) for d in doctors]


@router.post(
    "",
    response_model=schemas.DoctorOut,
    status_code=status.HTTP_201_CREATED,
    summary="Klinikaga shifokor qo'shish",
)
def add_doctor(
    data: schemas.DoctorCreate,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    clinic_id = get_current_clinic_id(credentials)

    name = data.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Shifokor ismi kiritilishi shart")

    telefon = normalize_telefon(data.telefon)
    if not PHONE_PATTERN.fullmatch(telefon):
        raise HTTPException(status_code=400, detail="Telefon +998XXXXXXXXX formatida bo'lishi kerak")

    if db.query(models.Doctor).filter(func.replace(models.Doctor.telefon, " ", "") == telefon).first():
        raise HTTPException(status_code=400, detail="Bu telefon raqamli shifokor allaqachon qo'shilgan")

    # xizmat shu klinikaniki va faol bo'lishi shart
    service = (
        db.query(models.Service)
        .filter(
            models.Service.id == data.service_id,
            models.Service.clinic_id == clinic_id,
            models.Service.active == 1,
        )
        .first()
    )
    if service is None:
        raise HTTPException(status_code=400, detail="Tanlangan mutaxassislik topilmadi")

    experience_text = str(data.experience).strip() if data.experience is not None else ""
    work_days_serialized = serialize_work_days(data.work_days)

    doctor = models.Doctor(
        clinic_id=clinic_id,
        service_id=service.id,
        name=name,
        telefon=telefon,
        experience=experience_text or None,
        photo_url=data.photo_url,
        work_days=work_days_serialized,
        is_active=1,
    )
    db.add(doctor)
    db.commit()
    db.refresh(doctor)
    return to_out(doctor)


@router.patch(
    "/{doctor_id}",
    response_model=schemas.DoctorOut,
    summary="Shifokor ma'lumotlari yoki holatini yangilash",
)
def update_doctor(
    doctor_id: int,
    data: schemas.DoctorUpdate,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    clinic_id = get_current_clinic_id(credentials)
    doctor = (
        db.query(models.Doctor)
        .filter(models.Doctor.id == doctor_id, models.Doctor.clinic_id == clinic_id)
        .first()
    )
    if doctor is None:
        raise HTTPException(status_code=404, detail="Shifokor topilmadi")

    updates = data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="Yangilash uchun maydon yuboring")

    if "is_active" in updates and updates["is_active"] is not None:
        doctor.is_active = 1 if updates["is_active"] else 0
    if "work_days" in updates:
        doctor.work_days = serialize_work_days(updates["work_days"])
    if "experience" in updates:
        exp = str(updates["experience"]).strip() if updates["experience"] is not None else ""
        doctor.experience = exp or None

    db.commit()
    db.refresh(doctor)
    return to_out(doctor)


@router.delete("/{doctor_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Shifokorni o'chirish")
def delete_doctor(
    doctor_id: int,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    clinic_id = get_current_clinic_id(credentials)
    doctor = (
        db.query(models.Doctor)
        .filter(models.Doctor.id == doctor_id, models.Doctor.clinic_id == clinic_id)
        .first()
    )
    if doctor is None:
        raise HTTPException(status_code=404, detail="Shifokor topilmadi")
    db.delete(doctor)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)