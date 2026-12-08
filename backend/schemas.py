from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserCreate(BaseModel):
    full_name: str = Field(max_length=100)
    email: EmailStr
    password: str = Field(min_length=8)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str
    email: EmailStr
    role: Literal["user", "agent", "admin"]
    created_at: datetime


class TicketCreate(BaseModel):
    title: str = Field(max_length=200)
    description: str
    priority: Literal["low", "medium", "high"] = "medium"
    category_id: int 


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str


class TicketResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    description: str
    priority: Literal["low", "medium", "high"]
    status: Literal["open", "in_progress", "resolved", "closed"]
    user_id: int
    assigned_to: int | None = None
    created_at: datetime
    category: CategoryResponse | None = None

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token:str
    token_type: str = "bearer"

class TicketUpdate(BaseModel):
    priority: Literal["low", "medium", "high"] | None = None
    status: Literal["open", "in_progress", "resolved", "closed"] | None = None
    assigned_to: int | None = None
    

class RoleUpdate(BaseModel):
    role: Literal["user", "agent", "admin"] | None = None
    

class CommentCreate(BaseModel):
    body: str = Field(min_length=1)
    
class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    body: str
    ticket_id: int
    user_id: int
    created_at: datetime
    
    
class AttachmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    ticket_id: int
    filename: str
    uploaded_by: int
    created_at: datetime