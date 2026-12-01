from datetime import datetime
from pydantic import BaseModel, EmailStr, Field

class RegisterRequest(BaseModel):
    clinic_name: str = Field(min_length=2, max_length=150)
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8)
    role: str = "DOCTOR"

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

class UserResponse(BaseModel):
    id: int
    clinic_id: int
    full_name: str
    email: EmailStr
    role: str
    model_config = {"from_attributes": True}

class PatientCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    phone: str | None = None
    date_of_birth: str | None = None
    preferred_language: str = "en"

class PatientResponse(PatientCreate):
    id: int
    clinic_id: int
    created_at: datetime
    model_config = {"from_attributes": True}

class VisitCreate(BaseModel):
    patient_id: int

class IntakeCreate(BaseModel):
    question_key: str
    answer: str
    language: str = "en"

class FactCreate(BaseModel):
    patient_id: int
    source_document_id: int | None = None
    fact_type: str
    value: str
    source_snippet: str | None = None
    confidence: float | None = Field(default=None, ge=0, le=1)

class FactVerify(BaseModel):
    status: str = Field(pattern="^(VERIFIED|EDITED|REJECTED)$")
    value: str | None = None
