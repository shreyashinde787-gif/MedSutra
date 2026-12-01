from pathlib import Path
import hashlib, uuid
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models import AppUser, MedicalDocument, Patient, ExtractedFact
from app.schemas import FactCreate

router = APIRouter()

@router.post("/upload/{patient_id}")
async def upload_document(patient_id: int, file: UploadFile = File(...),
                           user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.id == patient_id, Patient.clinic_id == user.clinic_id).first()
    if not patient: raise HTTPException(404, "Patient not found")
    content = await file.read()
    if len(content) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, "File too large")
    folder = Path(settings.upload_dir) / str(user.clinic_id) / str(patient_id)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{uuid.uuid4().hex}{Path(file.filename or '').suffix}"
    path.write_bytes(content)
    doc = MedicalDocument(clinic_id=user.clinic_id, patient_id=patient_id, uploaded_by=user.id,
                          storage_key=str(path), original_filename=file.filename or "upload",
                          content_type=file.content_type or "application/octet-stream",
                          size_bytes=len(content), sha256=hashlib.sha256(content).hexdigest())
    db.add(doc); db.commit(); db.refresh(doc)
    return {"id": doc.id, "filename": doc.original_filename, "size_bytes": doc.size_bytes}

@router.get("/patient/{patient_id}")
def list_documents(patient_id: int, user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    docs = db.query(MedicalDocument).filter(MedicalDocument.patient_id == patient_id,
                                             MedicalDocument.clinic_id == user.clinic_id).all()
    return [{"id": d.id, "filename": d.original_filename, "content_type": d.content_type,
             "size_bytes": d.size_bytes, "created_at": d.created_at} for d in docs]

@router.post("/facts")
def create_fact(data: FactCreate, user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.id == data.patient_id, Patient.clinic_id == user.clinic_id).first()
    if not patient: raise HTTPException(404, "Patient not found")
    fact = ExtractedFact(clinic_id=user.clinic_id, verification_status="PENDING", **data.model_dump())
    db.add(fact); db.commit(); db.refresh(fact)
    return {"id": fact.id, "fact_type": fact.fact_type, "value": fact.value,
            "source_snippet": fact.source_snippet, "confidence": fact.confidence,
            "verification_status": fact.verification_status}
