from datetime import datetime
import re

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from auth.auth import decode_access_token, normalize_uz_phone
from database.db import get_db
import models.models as models
import schemas.schemas as schemas

router = APIRouter(prefix="/appointments", tags=["Qabullar"])
alias_router = APIRouter(tags=["Qabulga yozilish"])
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_patient(credentials, db: Session) -> models.User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Yaroqli Bearer token talab qilinadi",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise unauthorized

    payload = decode_access_token(credentials.credentials)
    if not payload or payload.get("role") != "patient":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Faqat bemor hisobi uchun ruxsat berilgan")

    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError):
        raise unauthorized

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise unauthorized
    return user


def create_appointment(data: schemas.AppointmentCreate, credentials, db: Session):
    user = get_current_patient(credentials, db)

    clinic = db.query(models.Clinic).filter(models.Clinic.id == data.clinic_id).first()
    if clinic is None:
        raise HTTPException(status_code=404, detail="Klinika topilmadi")

    service = db.query(models.Service).filter(
        models.Service.id == data.service_id,
        models.Service.clinic_id == data.clinic_id,
        models.Service.active == 1,
    ).first()
    if service is None:
        raise HTTPException(status_code=404, detail="Xizmat topilmadi")

    if data.doctor_id is not None:
        doctor = db.query(models.Doctor).filter(
            models.Doctor.id == data.doctor_id,
            models.Doctor.clinic_id == data.clinic_id,
        ).first()
        if doctor is None:
            raise HTTPException(status_code=404, detail="Shifokor topilmadi")
        if doctor.service_id != service.id:
            raise HTTPException(status_code=400, detail="Shifokor tanlangan xizmatga mos emas")

    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", data.date):
        raise HTTPException(status_code=400, detail="Sana YYYY-MM-DD formatida bo'lishi kerak")
    if not re.fullmatch(r"\d{2}:\d{2}", data.time):
        raise HTTPException(status_code=400, detail="Vaqt HH:MM formatida bo'lishi kerak")

    try:
        datetime.strptime(f"{data.date} {data.time}", "%Y-%m-%d %H:%M")
    except ValueError:
        raise HTTPException(status_code=400, detail="Sana yoki vaqt noto'g'ri")

    if data.duration <= 0:
        raise HTTPException(status_code=400, detail="Davomiylik 0 dan katta bo'lishi kerak")

    service_duration_match = re.match(r"\s*(\d+)", service.duration or "")
    appointment_duration = (
        int(service_duration_match.group(1)) if service_duration_match else data.duration
    )

    duplicate = db.query(models.Appointment).filter(
        models.Appointment.user_id == user.id,
        models.Appointment.date == data.date,
        models.Appointment.time == data.time,
        models.Appointment.status != models.AppointmentStatus.cancelled,
    ).first()
    if duplicate:
        raise HTTPException(status_code=409, detail="Bu sana va vaqtda qabulingiz mavjud")

    if data.doctor_id is not None:
        doctor_booking = db.query(models.Appointment).filter(
            models.Appointment.doctor_id == data.doctor_id,
            models.Appointment.date == data.date,
            models.Appointment.time == data.time,
            models.Appointment.status != models.AppointmentStatus.cancelled,
        ).first()
        if doctor_booking:
            raise HTTPException(status_code=409, detail="Bu vaqt shifokor uchun band")

    appointment = models.Appointment(
        user_id=user.id,
        clinic_id=data.clinic_id,
        service_id=data.service_id,
        doctor_id=data.doctor_id,
        date=data.date,
        time=data.time,
        duration=appointment_duration,
        price=service.price,
        patient_name=f"{user.ism} {user.familiya}".strip(),
        patient_phone=normalize_uz_phone(user.telefon),
        status=models.AppointmentStatus.pending,
    )
    db.add(appointment)
    db.commit()
    db.refresh(appointment)
    return appointment


@router.post("", response_model=schemas.AppointmentOut, status_code=status.HTTP_201_CREATED, summary="Qabulga yozilish")
def book_appointment(
    data: schemas.AppointmentCreate,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    return create_appointment(data, credentials, db)


@router.get("", response_model=list[schemas.AppointmentOut], summary="Mening qabullarim")
def get_my_appointments(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    user = get_current_patient(credentials, db)
    return db.query(models.Appointment).filter(models.Appointment.user_id == user.id).order_by(models.Appointment.created_at.desc()).all()


@alias_router.post("/qabulga_yozilish", response_model=schemas.AppointmentOut, status_code=status.HTTP_201_CREATED, summary="Qabulga yozilish")
def qabulga_yozilish_alias(
    data: schemas.AppointmentCreate,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    return create_appointment(data, credentials, db)
