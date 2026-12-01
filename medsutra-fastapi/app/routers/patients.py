from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models import AppUser, Patient, Visit, IntakeResponse
from app.schemas import PatientCreate, PatientResponse, VisitCreate, IntakeCreate

router = APIRouter()

@router.post("", response_model=PatientResponse)
def create_patient(data: PatientCreate, user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    patient = Patient(clinic_id=user.clinic_id, **data.model_dump())
    db.add(patient); db.commit(); db.refresh(patient)
    return patient

@router.get("", response_model=list[PatientResponse])
def list_patients(user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Patient).filter(Patient.clinic_id == user.clinic_id).order_by(Patient.created_at.desc()).all()

@router.get("/{patient_id}", response_model=PatientResponse)
def get_patient(patient_id: int, user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.id == patient_id, Patient.clinic_id == user.clinic_id).first()
    if not patient: raise HTTPException(404, "Patient not found")
    return patient

@router.post("/{patient_id}/visits")
def create_visit(patient_id: int, data: VisitCreate, user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    if patient_id != data.patient_id: raise HTTPException(400, "Patient mismatch")
    patient = db.query(Patient).filter(Patient.id == patient_id, Patient.clinic_id == user.clinic_id).first()
    if not patient: raise HTTPException(404, "Patient not found")
    visit = Visit(clinic_id=user.clinic_id, patient_id=patient_id)
    db.add(visit); db.commit(); db.refresh(visit)
    return {"id": visit.id, "patient_id": visit.patient_id, "status": visit.status}

@router.post("/{patient_id}/visits/{visit_id}/intake")
def save_intake(patient_id: int, visit_id: int, data: IntakeCreate,
                user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    visit = db.query(Visit).filter(Visit.id == visit_id, Visit.patient_id == patient_id,
                                   Visit.clinic_id == user.clinic_id).first()
    if not visit: raise HTTPException(404, "Visit not found")
    item = IntakeResponse(visit_id=visit.id, **data.model_dump())
    db.add(item); db.commit(); db.refresh(item)
    return {"id": item.id, **data.model_dump()}
