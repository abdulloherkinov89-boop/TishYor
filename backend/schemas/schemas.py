from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field
from models.models import ClinicStatus


class UserCreate(BaseModel):
    ism: str
    familiya: str
    telefon: str
    role: Literal["patient"] = "patient"


class LoginRequest(BaseModel):
    telefon: str
    role: Literal["patient", "clinic"] | None = None


class UserOut(BaseModel):
    id: int
    ism: str
    familiya: str
    telefon: str
    role: str
    created_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class ClinicRegister(BaseModel):
    name: str
    telefon: str
    address: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    patients_served: Optional[int] = None
    license_number: Optional[str] = None
    description: str | None = None
    logo_url: str | None = None


class ClinicCreated(BaseModel):
    id: int
    name: str
    status: ClinicStatus
    telefon: Optional[str] = None
    address: Optional[str] = None
    patients_served: Optional[int] = None
    logo_url: Optional[str] = None
    created_at: Optional[datetime] = None


class ClinicRegisterResponse(BaseModel):
    clinic: ClinicCreated
    access_token: str
    token_type: str = "bearer"
    role: str = "clinic"


class ClinicResponse(BaseModel):
    id: int
    name: str
    telefon: str
    address: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    patients_served: Optional[int] = None
    license_number: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None
    status: ClinicStatus
    created_at: datetime
    tag: str
    rating: str
    gradient_start: str
    gradient_end: str

    class Config:
        from_attributes = True


class ClinicStats(BaseModel):
    patients_served: int
    rating: str
    doctors_count: int
    today_appointments: int = 0
    new_requests: int = 0
    monthly_income: float = 0
    latest_appointment: dict | None = None
    expanded_field: Optional[str] = None  # yangi qo'shilgan maydon


class ClinicOut(BaseModel):
    id: int
    name: str
    tag: str
    description: str | None = None
    logo_url: str | None = None
    rating: str
    address: str
    gradient_start: str
    gradient_end: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    patients_served: Optional[int] = None
    license_number: Optional[str] = None
    status: ClinicStatus

    class Config:
        from_attributes = True


# creat hizmat va narxlar schems
class ServiceCreate(BaseModel):
    name: str
    price: float
    duration: Optional[str] = "30"


class ServiceUpdate(BaseModel):
    price: Optional[float] = None
    price_from: Optional[bool] = False
    duration: Optional[str] = None
    active: Optional[bool] = True


class ServiceOut(BaseModel):
    id: int
    clinic_id: int
    name: str
    category: str
    price: float
    price_from: bool
    duration: str
    active: bool

    class Config:
        from_attributes = True


# shifokorlar
class DoctorCreate(BaseModel):
    name: str
    telefon: str
    service_id: int
    experience: Optional[str | int] = None
    photo_url: Optional[str] = None
    work_days: list[str] = Field(default_factory=list)


class DoctorUpdate(BaseModel):
    is_active: Optional[bool] = None
    work_days: Optional[list[str]] = None
    experience: Optional[str | int] = None


class DoctorOut(BaseModel):
    id: int
    clinic_id: int
    name: str
    telefon: str
    experience: Optional[str] = None
    photo_url: Optional[str] = None
    service_id: int
    specialty: str   # xizmat nomi
    price: float     # xizmat narxi (so'm)
    work_days: list[str] = Field(default_factory=list)
    is_active: bool = True


class PublicDoctorOut(BaseModel):
    id: int
    clinic_id: int
    name: str
    experience: Optional[str] = None
    photo_url: Optional[str] = None
    service_id: int
    specialty: str
    price: float
    price_from: bool = False
    duration: Optional[str] = None
    work_days: list[str] = Field(default_factory=list)


class ClinicDetailOut(ClinicOut):
    services: list[ServiceOut] = Field(default_factory=list)
    doctors: list[PublicDoctorOut] = Field(default_factory=list)


class AppointmentCreate(BaseModel):
    clinic_id: int
    service_id: int
    doctor_id: Optional[int] = None
    date: str
    time: str
    duration: int
    price: Optional[float] = None


class AppointmentOut(BaseModel):
    id: int
    user_id: int
    clinic_id: int
    service_id: int
    doctor_id: Optional[int] = None
    date: str
    time: str
    duration: int
    price: Optional[float] = None
    patient_name: str
    patient_phone: str
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class AppointmentUpdate(BaseModel):
    status: Optional[str] = None
    doctor_id: Optional[int] = None