# MedSutra Backend — FastAPI + MySQL

Clean restart. No Docker, Java, Maven, or Lombok.

## Run
```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

Run `create_databases.sql` in MySQL Workbench first.

Open http://127.0.0.1:8000/docs

## MVP
Clinic/admin registration → JWT login → patients → visits/intake → document upload → traceable extracted facts → health timeline → doctor verification/audit.

OCR and LLM providers are intentionally isolated for the next integration step.
