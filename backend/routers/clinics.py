import re
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from auth.auth import (
    create_access_token,
    decode_access_token,
    extract_uz_phone_digits,
    normalize_uz_phone,
    phone_lookup_expression,
)
from database.db import get_db
import models.models as models
import schemas.schemas as schemas
from .services import get_current_clinic_id

router = APIRouter(prefix="/clinics", tags=["Klinikalar"])
bearer_scheme = HTTPBearer(auto_error=False)
UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads"
LOGOS_DIR = UPLOADS_DIR / "logos"
MAX_LOGO_SIZE = 10 * 1024 * 1024
PHONE_PATTERN = re.compile(r"^\+998\d{9}$")
IMAGE_TYPES = {
    "image/jpeg": (".jpg", lambda data: data.startswith(b"\xff\xd8\xff")),
    "image/png": (".png", lambda data: data.startswith(b"\x89PNG\r\n\x1a\n")),
    "image/gif": (".gif", lambda data: data.startswith((b"GIF87a", b"GIF89a"))),
    "image/webp": (".webp", lambda data: data.startswith(b"RIFF") and data[8:12] == b"WEBP"),
    "image/bmp": (".bmp", lambda data: data.startswith(b"BM")),
}


def normalize_telefon(telefon: str) -> str:
    digits = extract_uz_phone_digits(telefon)
    return f"+{digits}" if digits else ""


@router.post(
    "/register",
    response_model=schemas.ClinicRegisterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Klinikani ro'yxatdan o'tkazish",
)
def register_clinic(data: schemas.ClinicRegister, db: Session = Depends(get_db)):
    missing_fields = {
        field: "Ushbu maydonni to'ldirish shart"
        for field, value in (("name", data.name), ("address", data.address))
        if not value.strip()
    }
    if missing_fields:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=missing_fields)

    try:
        telefon = normalize_uz_phone(data.telefon)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"telefon": "Telefon +998XXXXXXXXX formatida bo'lishi kerak"},
        )

    if data.patients_served is not None and data.patients_served < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"patients_served": "Bemorlar soni manfiy bo'lishi mumkin emas"},
        )

    digits = extract_uz_phone_digits(telefon)
    existing_clinic = (
        db.query(models.Clinic)
        .filter(phone_lookup_expression(models.Clinic.telefon) == digits)
        .first()
    )
    if existing_clinic is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu telefon raqam bilan klinika allaqachon ro'yxatdan o'tgan",
        )

    # Avoid ambiguous phone-based login between patient and clinic accounts.
    existing_user = (
        db.query(models.User)
        .filter(phone_lookup_expression(models.User.telefon) == digits)
        .first()
    )
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu telefon raqam boshqa hisobda ishlatilmoqda",
        )

    clinic = models.Clinic(
        name=data.name.strip(),
        telefon=telefon,
        address=data.address.strip(),
        latitude=data.latitude,
        longitude=data.longitude,
        patients_served=data.patients_served,
        license_number=(data.license_number.strip() or None) if data.license_number else None,
        description=data.description,
        logo_url=data.logo_url,
        status=models.ClinicStatus.approved,
    )
    db.add(clinic)
    try:
        db.commit()
        db.refresh(clinic)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu telefon raqam bilan klinika allaqachon ro'yxatdan o'tgan",
        )

    token = create_access_token(clinic.id, clinic.telefon, role="clinic")
    return schemas.ClinicRegisterResponse(
        clinic=schemas.ClinicCreated(
            id=clinic.id,
            name=clinic.name,
            status=clinic.status,
            telefon=clinic.telefon,
            address=clinic.address,
            patients_served=clinic.patients_served,
            logo_url=clinic.logo_url,
            created_at=clinic.created_at,
        ),
        access_token=token,
    )


@router.post("/upload-logo", summary="Klinika logotipini yuklash")
async def upload_logo(request: Request, file: UploadFile = File(...)):
    image_type = IMAGE_TYPES.get(file.content_type or "")
    if image_type is None:
        raise HTTPException(status_code=400, detail="Faqat rasm fayllarini yuklash mumkin")

    content = await file.read(MAX_LOGO_SIZE + 1)
    if len(content) > MAX_LOGO_SIZE:
        raise HTTPException(status_code=413, detail="Rasm hajmi 5 MB dan oshmasligi kerak")
    if not image_type[1](content):
        raise HTTPException(status_code=400, detail="Yuklangan fayl haqiqiy rasm emas")

    LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{image_type[0]}"
    (LOGOS_DIR / filename).write_bytes(content)
    logo_url = f"{str(request.base_url).rstrip('/')}/uploads/logos/{filename}"
    return {"logo_url": logo_url}


@router.get("", response_model=list[schemas.ClinicOut], include_in_schema=False)
@router.get("/", response_model=list[schemas.ClinicOut])
def get_clinics(db: Session = Depends(get_db)):
    return (
        db.query(models.Clinic)
        .filter(models.Clinic.status != models.ClinicStatus.rejected)
        .all()
    )


@router.get("/me", response_model=schemas.ClinicResponse, summary="Joriy klinika ma'lumotlari")
def get_my_clinic(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Yaroqli Bearer token talab qilinadi",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise unauthorized

    payload = decode_access_token(credentials.credentials)
    if not payload:
        raise unauthorized
    if payload.get("role") != "clinic":
        raise HTTPException(status_code=403, detail="Faqat klinika hisobi uchun ruxsat berilgan")

    try:
        clinic_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError):
        raise unauthorized

    clinic = db.query(models.Clinic).filter(models.Clinic.id == clinic_id).first()
    if clinic is None:
        raise HTTPException(status_code=404, detail="Klinika topilmadi")
    return clinic


@router.get("/me/stats", response_model=schemas.ClinicStats, summary="Joriy klinika statistikasi")
def get_my_clinic_stats(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    clinic_id = get_current_clinic_id(credentials)
    clinic = db.query(models.Clinic).filter(models.Clinic.id == clinic_id).first()
    if clinic is None:
        raise HTTPException(status_code=404, detail="Klinika topilmadi")

    doctors_count = db.query(func.count(models.Doctor.id)).filter(models.Doctor.clinic_id == clinic_id).scalar() or 0
    today_key = date.today().isoformat()

    today_appointments = db.query(func.count(models.Appointment.id)).filter(
        models.Appointment.clinic_id == clinic_id,
        models.Appointment.date == today_key,
        models.Appointment.status != models.AppointmentStatus.cancelled,
    ).scalar() or 0

    new_requests = db.query(func.count(models.Appointment.id)).filter(
        models.Appointment.clinic_id == clinic_id,
        models.Appointment.status == models.AppointmentStatus.pending,
    ).scalar() or 0

    month_prefix = date.today().strftime("%Y-%m")
    monthly_income = db.query(func.sum(models.Appointment.price)).filter(
        models.Appointment.clinic_id == clinic_id,
        models.Appointment.date.like(f"{month_prefix}%"),
        models.Appointment.status == models.AppointmentStatus.completed,
    ).scalar() or 0

    latest = db.query(models.Appointment).filter(
        models.Appointment.clinic_id == clinic_id,
        models.Appointment.status == models.AppointmentStatus.pending,
    ).order_by(models.Appointment.created_at.desc()).first()

    latest_data = None
    if latest:
        service = db.query(models.Service).filter(models.Service.id == latest.service_id).first()
        latest_data = {
            "id": latest.id,
            "patient_name": latest.patient_name,
            "service_name": service.name if service else None,
            "time": latest.time,
            "date": latest.date,
        }

    return schemas.ClinicStats(
        patients_served=clinic.patients_served or 0,
        rating=clinic.rating or "Yangi",
        doctors_count=doctors_count,
        today_appointments=today_appointments,
        new_requests=new_requests,
        monthly_income=float(monthly_income),
        latest_appointment=latest_data,
    )


@router.get("/{clinic_id}/slots", summary="Klinika bo'sh qabul vaqtlarini olish")
def get_clinic_slots(
    clinic_id: int,
    date: str,
    service_id: int | None = None,
    db: Session = Depends(get_db),
):
    clinic = db.query(models.Clinic).filter(
        models.Clinic.id == clinic_id,
        models.Clinic.status != models.ClinicStatus.rejected,
    ).first()
    if clinic is None:
        raise HTTPException(status_code=404, detail="Klinika topilmadi")

    try:
        requested_date = datetime.strptime(date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Sana YYYY-MM-DD formatida bo'lishi kerak")

    duration = 30
    if service_id is not None:
        service = db.query(models.Service).filter(
            models.Service.id == service_id,
            models.Service.clinic_id == clinic_id,
            models.Service.active == 1,
        ).first()
        if service is None:
            raise HTTPException(status_code=404, detail="Xizmat topilmadi")
        duration_match = re.match(r"\s*(\d+)", service.duration or "")
        if duration_match:
            duration = int(duration_match.group(1))

    # Klinika jadvali hozircha 09:00-18:00; 30 daqiqalik qadam bilan bo'sh vaqtlar.
    appointments_query = db.query(models.Appointment).filter(
        models.Appointment.clinic_id == clinic_id,
        models.Appointment.date == date,
        models.Appointment.status != models.AppointmentStatus.cancelled,
    )
    if service_id is not None:
        appointments_query = appointments_query.filter(models.Appointment.service_id == service_id)
    booked = appointments_query.all()

    now = datetime.now()
    slots = []
    start_minute = 9 * 60
    close_minute = 18 * 60
    for minute in range(start_minute, close_minute - duration + 1, 30):
        slot_start = datetime.combine(requested_date, datetime.min.time()) + timedelta(minutes=minute)
        slot_end = slot_start + timedelta(minutes=duration)
        if requested_date == now.date() and slot_start <= now:
            continue

        conflict = False
        for appointment in booked:
            try:
                booked_start = datetime.strptime(f"{appointment.date} {appointment.time}", "%Y-%m-%d %H:%M")
            except ValueError:
                continue
            booked_end = booked_start + timedelta(minutes=appointment.duration)
            if slot_start < booked_end and booked_start < slot_end:
                conflict = True
                break
        if not conflict:
            slots.append(slot_start.strftime("%H:%M"))

    return {"slots": slots}


@router.delete(
    "/me",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Joriy klinikani o'chirish",
)
def delete_my_clinic(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Yaroqli Bearer token talab qilinadi",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise unauthorized

    payload = decode_access_token(credentials.credentials)
    if not payload:
        raise unauthorized
    if payload.get("role") != "clinic":
        raise HTTPException(status_code=403, detail="Faqat klinika hisobi uchun ruxsat berilgan")

    try:
        clinic_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError):
        raise unauthorized

    clinic = db.query(models.Clinic).filter(models.Clinic.id == clinic_id).first()
    if clinic is None:
        raise HTTPException(status_code=404, detail="Klinika topilmadi")

    db.delete(clinic)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/search")
def search_clinics(q: str = "", db: Session = Depends(get_db)):
    normalized_query = q.strip()
    clinic_query = db.query(models.Clinic).filter(
        models.Clinic.status != models.ClinicStatus.rejected
    )

    if normalized_query:
        query_lower = normalized_query.lower()
        service_clinic_ids = (
            db.query(models.Service.clinic_id)
            .filter(
                models.Service.active == 1,
                or_(
                    func.lower(models.Service.name).like(f"%{query_lower}%"),
                    func.lower(models.Service.category).like(f"%{query_lower}%"),
                ),
            )
            .distinct()
            .subquery()
        )
        clinic_query = clinic_query.filter(
            or_(
                func.lower(models.Clinic.name).like(f"%{query_lower}%"),
                func.lower(models.Clinic.address).like(f"%{query_lower}%"),
                func.lower(models.Clinic.description).like(f"%{query_lower}%")
                if models.Clinic.description is not None else False,
                models.Clinic.id.in_(db.query(service_clinic_ids.c.clinic_id)),
            )
        )

    clinics = clinic_query.all()
    clinic_ids = [clinic.id for clinic in clinics]
    services_by_clinic = {}

    if clinic_ids:
        services = (
            db.query(models.Service)
            .filter(
                models.Service.clinic_id.in_(clinic_ids),
                models.Service.active == 1,
            )
            .all()
        )
        for service in services:
            services_by_clinic.setdefault(service.clinic_id, []).append({
                "id": service.id,
                "name": service.name,
                "category": service.category,
                "price": service.price,
                "price_from": service.price_from,
                "duration": service.duration,
            })

    result_clinics = []
    query_lower = normalized_query.lower()
    for clinic in clinics:
        clinic_services = services_by_clinic.get(clinic.id, [])
        matched_services = []
        if query_lower:
            matched_services = [
                service for service in clinic_services
                if query_lower in service["name"].lower()
                or query_lower in (service["category"] or "").lower()
            ]

        result_clinics.append({
            "id": clinic.id,
            "name": clinic.name,
            "address": clinic.address,
            "description": clinic.description,
            "logo_url": clinic.logo_url,
            "rating": clinic.rating,
            "patients_served": clinic.patients_served,
            "gradient_start": clinic.gradient_start,
            "gradient_end": clinic.gradient_end,
            "distance": None,
            "services": clinic_services,
            "matched_services": matched_services,
        })

    return {"clinics": result_clinics, "query": normalized_query}


@router.get("/{clinic_id}", response_model=schemas.ClinicDetailOut)
def get_clinic(clinic_id: int, db: Session = Depends(get_db)):
    clinic = (
        db.query(models.Clinic)
        .filter(
            models.Clinic.id == clinic_id,
            models.Clinic.status != models.ClinicStatus.rejected,
        )
        .first()
    )
    if clinic is None:
        raise HTTPException(status_code=404, detail="Klinika topilmadi")

    services = (
        db.query(models.Service)
        .filter(models.Service.clinic_id == clinic_id, models.Service.active == 1)
        .order_by(models.Service.id)
        .all()
    )
    doctor_services = (
        db.query(models.Doctor, models.Service)
        .join(models.Service, models.Doctor.service_id == models.Service.id)
        .filter(
            models.Doctor.clinic_id == clinic_id,
            models.Doctor.is_active == 1,
            models.Service.active == 1,
        )
        .order_by(models.Doctor.id)
        .all()
    )

    from .doctors import parse_work_days

    return {
        **schemas.ClinicOut.model_validate(clinic).model_dump(),
        "services": services,
        "doctors": [
            {
                "id": doctor.id,
                "clinic_id": doctor.clinic_id,
                "name": doctor.name,
                "experience": doctor.experience,
                "photo_url": doctor.photo_url,
                "service_id": service.id,
                "specialty": service.name,
                "price": service.price,
                "price_from": service.price_from,
                "duration": service.duration,
                "work_days": parse_work_days(doctor.work_days),
            }
            for doctor, service in doctor_services
        ],
    }


