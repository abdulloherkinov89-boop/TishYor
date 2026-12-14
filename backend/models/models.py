from datetime import datetime
from enum import Enum

from sqlalchemy import Column, DateTime, Enum as SqlEnum, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from database.db import Base


class ClinicStatus(str, Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"


class AppointmentStatus(str, Enum):
    pending = "pending"
    approved = "approved"
    cancelled = "cancelled"
    completed = "completed"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    ism = Column(String, nullable=False)
    familiya = Column(String, nullable=False)
    telefon = Column(String, unique=True, nullable=False, index=True)
    role = Column(String, default="patient", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Clinic(Base):
    __tablename__ = "clinics"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    telefon = Column(String, unique=True, nullable=False)
    address = Column(String, nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    patients_served = Column(Integer, nullable=True)
    license_number = Column(String, nullable=True)
    description = Column(String, nullable=True)
    logo_url = Column(String, nullable=True)
    status = Column(
        SqlEnum(
            ClinicStatus,
            values_callable=lambda enum_class: [item.value for item in enum_class],
            native_enum=False,
            validate_strings=True,
        ),
        default=ClinicStatus.pending,
        nullable=False,
    )
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    tag = Column(String, default="KLINIKA")
    rating = Column(String, default="Yangi")
    gradient_start = Column(String, default="#7F77DD")
    gradient_end = Column(String, default="#5742A9")


class Service(Base):
    __tablename__ = "yaratish_xizmat"

    id = Column(Integer, primary_key=True, index=True)
    clinic_id = Column(Integer, nullable=False, index=True)
    name = Column(String, nullable=False)
    category = Column(String, default="Asosiy xizmatlar", nullable=False)
    price = Column(Float, nullable=False)
    price_from = Column(Integer, default=0, nullable=False)
    duration = Column(String, default="30", nullable=False)
    active = Column(Integer, default=1, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Doctor(Base):
    __tablename__ = "doctors"

    id = Column(Integer, primary_key=True, index=True)
    clinic_id = Column(Integer, nullable=False, index=True)
    service_id = Column(Integer, ForeignKey("yaratish_xizmat.id"), nullable=False, index=True)
    name = Column(String, nullable=False)
    telefon = Column(String, unique=True, nullable=False)
    experience = Column(String, nullable=True)
    photo_url = Column(String, nullable=True)
    work_days = Column(String, nullable=True)
    is_active = Column(Integer, default=1, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    service = relationship("Service")


class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    clinic_id = Column(Integer, nullable=False, index=True)
    service_id = Column(Integer, nullable=False, index=True)
    doctor_id = Column(Integer, nullable=True, index=True)
    date = Column(String, nullable=False)
    time = Column(String, nullable=False)
    duration = Column(Integer, nullable=False)
    price = Column(Float, nullable=True)
    patient_name = Column(String, nullable=False)
    patient_phone = Column(String, nullable=False)
    status = Column(
        SqlEnum(
            AppointmentStatus,
            values_callable=lambda enum_class: [item.value for item in enum_class],
            native_enum=False,
            validate_strings=True,
        ),
        default=AppointmentStatus.pending,
        nullable=False,
    )
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)