from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models import AppUser, Patient, ExtractedFact, AuditLog
from app.schemas import FactVerify

router = APIRouter()

@router.get("/{patient_id}")
def patient_timeline(patient_id: int, user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.id == patient_id, Patient.clinic_id == user.clinic_id).first()
    if not patient: raise HTTPException(404, "Patient not found")
    facts = db.query(ExtractedFact).filter(ExtractedFact.patient_id == patient_id,
                                            ExtractedFact.clinic_id == user.clinic_id).order_by(ExtractedFact.created_at.desc()).all()
    return {"patient": {"id": patient.id, "full_name": patient.full_name,
                        "preferred_language": patient.preferred_language},
            "facts": [{"id": f.id, "type": f.fact_type, "value": f.value,
                       "source_snippet": f.source_snippet, "confidence": f.confidence,
                       "verification_status": f.verification_status,
                       "source_document_id": f.source_document_id,
                       "created_at": f.created_at} for f in facts]}

@router.patch("/facts/{fact_id}/verify")
def verify_fact(fact_id: int, data: FactVerify, user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    fact = db.query(ExtractedFact).filter(ExtractedFact.id == fact_id,
                                           ExtractedFact.clinic_id == user.clinic_id).first()
    if not fact: raise HTTPException(404, "Fact not found")
    if data.status == "EDITED" and not data.value:
        raise HTTPException(400, "Edited facts need a value")
    if data.value is not None: fact.value = data.value
    fact.verification_status = data.status
    fact.verified_by = user.id
    fact.verified_at = datetime.utcnow()
    db.add(AuditLog(clinic_id=user.clinic_id, actor_user_id=user.id,
                    entity_type="EXTRACTED_FACT", entity_id=fact.id,
                    action=data.status, details=f"Fact verification changed to {data.status}"))
    db.commit()
    return {"id": fact.id, "status": fact.verification_status, "value": fact.value}
