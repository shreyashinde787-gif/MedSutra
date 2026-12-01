from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import AppUser
from app.security import decode_access_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    try:
        user_id = decode_access_token(token)
    except Exception:
        raise HTTPException(401, "Invalid or expired token")
    user = db.get(AppUser, user_id)
    if not user:
        raise HTTPException(401, "User not found")
    return user
