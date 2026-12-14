import jwt
import uuid
import models  # noqa: F401  (needed so SQLAlchemy knows the User and Ticket tables)
from config import settings
from database import Base, engine, get_db
from fastapi import Depends, FastAPI, HTTPException, UploadFile, File
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from models import Ticket, User, Category, Comment, Attachment
from schemas import (
    LoginRequest,
    TicketCreate,
    TicketResponse,
    Token,
    UserCreate,
    UserResponse,
    CategoryResponse,
    TicketUpdate,
    RoleUpdate,
    CommentCreate,
    CommentResponse,
    AttachmentResponse,
)
from security import create_access_token, hash_password, verify_password
from sqlalchemy import select, text, func
from sqlalchemy.orm import Session
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pathlib import Path


app = FastAPI(title="CloudDesk AI API", version="0.1.0")
bearer_scheme = HTTPBearer()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5500"],
    allow_methods=["*"],
    allow_headers=["*"],
)
# Attachment settings 
UPLOAD_DIR = Path(__file__).parent / "uploads"
ALLOWED_TYPES = {"image/jpeg", "image/png", "application/pdf"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB

@app.get("/health")
def health():
    return {"status": "ok"}

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
) -> User:
    # 1. Take the token out of the "Authorization: Bearer <token>" header
    token = credentials.credentials

    # 2. Check the stamp (signature) and expiry, then read the user id
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
        user_id = int(payload.get("sub"))
    except (jwt.InvalidTokenError, TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    # 3. Find the user in the database
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    # 4. Give the user to the endpoint that asked for it
    return user

def require_staff(current_user: User = Depends(get_current_user)) -> User:  # noqa: B008
    if current_user.role not in ["agent", "admin"]:
        raise HTTPException(status_code=403, detail="Staff access required")
    return current_user

def get_ticket_for_user(
    ticket_id: int,
    current_user: User = Depends(get_current_user),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
) -> Ticket:
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")

    is_staff = current_user.role in ["agent", "admin"]
    is_owner = ticket.user_id == current_user.id
    if not (is_staff or is_owner):
        raise HTTPException(status_code=403, detail="Access denied")

    return ticket

def require_admin(current_user: User = Depends(get_current_user)) -> User:  # noqa: B008
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


@app.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):  # noqa: B008
    return current_user


@app.get("/hello")
async def hello():
    return {"message": "Hello, World!"}

@app.get("/health")
def health():
    return {"status": "ok"}

@app.get("/health/db")
def health_check(db: Session = Depends(get_db)):  # noqa: B008
    try:
        db.execute(text("SELECT 1"))
        return {"database": "ok"}
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=503, detail="database unavailable")

@app.get("/categories", response_model=list[CategoryResponse])
def list_categories(db: Session = Depends(get_db)):  # noqa: B008
    categories = db.execute(select(Category).order_by(Category.name)).scalars().all()
    return categories

@app.post("/register", response_model=UserResponse, status_code=201)
def register(user_data: UserCreate, db: Session = Depends(get_db)):  # noqa: B008
    # make the email lowercase
    email = user_data.email.lower()
    # check if the email already exists
    existing_user = (
        db.execute(select(User).where(User.email == email)).scalars().first()
    )
    if existing_user:
        raise HTTPException(status_code=409, detail="Email already registered")

    # hash the password
    hashed = hash_password(user_data.password)
    new_user = User(full_name=user_data.full_name, email=email, password_hash=hashed)

    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user


@app.post("/login", response_model=Token)
def login(login_data: LoginRequest, db: Session = Depends(get_db)):  # noqa: B008
    email = login_data.email.lower()
    user = db.execute(select(User).where(User.email == email)).scalars().first()
    if not user or not verify_password(login_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    token = create_access_token(user.id)
    return Token(access_token=token)


@app.post("/tickets", response_model=TicketResponse, status_code=201)
def create_ticket(
    ticket_data: TicketCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):  # noqa: B008

    # 1. Check the category exists BEFORE saving anything
    if db.get(Category, ticket_data.category_id) is None:
        raise HTTPException(status_code=400, detail="Invalid category_id")
        # 2. Build the ticket
    new_ticket = Ticket(
        title=ticket_data.title,
        description=ticket_data.description,
        priority=ticket_data.priority,
        user_id=current_user.id,
        category_id=ticket_data.category_id
    )
    # 3. Save it to the database
    db.add(new_ticket)
    db.commit()
    db.refresh(new_ticket)
    return new_ticket


@app.get("/tickets", response_model=list[TicketResponse])
def list_my_tickets(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):  # noqa: B008
    tickets = (
        db.execute(select(Ticket).where(Ticket.user_id == current_user.id))
        .scalars()
        .all()
    )
    return tickets


@app.get("/admin/tickets", response_model=list[TicketResponse])
def list_all_tickets(
    current_user: User = Depends(require_staff),  # noqa: B008
     db: Session = Depends(get_db)  # noqa: B008
): 
    tickets = (
        db.execute(select(Ticket).order_by(Ticket.created_at.desc()))
        .scalars()
        .all()
    )
    return tickets

@app.patch("/admin/tickets/{ticket_id}", response_model=TicketResponse)
def update_ticket(
    ticket_id: int,
    ticket_data: TicketUpdate,
    current_user: User = Depends(require_staff),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
    # 1. Find the ticket, 404 if it doesn't exist
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")

    # 2. Keep only the fields the admin actually sent
    updates = ticket_data.model_dump(exclude_unset=True)
    
    # 3. If an assignee was sent (not null), check it's a real staff member
    assignee_id = updates.get("assigned_to")
    if assignee_id is not None:
        assignee = db.get(User, assignee_id)
        if assignee is None or assignee.role not in ["agent", "admin"]:
            raise HTTPException(status_code=400, detail="Invalid assigned_to")


    # 4. Apply each change to the ticket
    for key, value in updates.items():
        setattr(ticket, key, value)

    # 4. Save and return the updated ticket
    db.commit()
    db.refresh(ticket)
    return ticket

@app.get("/admin/staff", response_model=list[UserResponse])
def list_staff(
    current_user: User = Depends(require_staff),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
    staff = (
        db.execute(
            select(User)
            .where(User.role.in_(["agent", "admin"]))
            .order_by(User.full_name)
        )
        .scalars()
        .all()
    )
    return staff

@app.get("/admin/users", response_model=list[UserResponse])
def list_users(
    current_user: User = Depends(require_admin),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
    users = (
        db.execute(
            select(User)
            .order_by(User.full_name)
        )
        .scalars()
        .all()
    )
    return users

@app.patch("/admin/users/{user_id}/role", response_model=UserResponse)
def update_user_role(
    user_id: int,
    role_data: RoleUpdate,
    current_user: User = Depends(require_admin),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    if current_user.id == user_id:
        raise HTTPException(status_code=400, detail="Cannot change your own role")
    user.role = role_data.role
    db.commit()
    db.refresh(user)
    return user


@app.get("/admin/stats")
def get_admin_stats(
    current_user: User = Depends(require_staff),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
    # 1. Total tickets → one number
    total = db.execute(select(func.count(Ticket.id)).select_from(Ticket)).scalar_one()

    # 2. How many tickets per status
    status_rows = db.execute(
        select(Ticket.status, func.count(Ticket.id)).group_by(Ticket.status)
    ).all()

    # 3. How many tickets per priority
    priority_rows = db.execute(
        select(Ticket.priority, func.count(Ticket.id)).group_by(Ticket.priority)
    ).all()

    # 4. How many tickets per category (needs a join: the name lives in categories)
    category_rows = db.execute(
        select(Category.name, func.count(Ticket.id))
        .join(Ticket, Ticket.category_id == Category.id)
        .group_by(Category.name)
    ).all()

    return {
        "total": total,
        "by_status": dict(status_rows),
        "by_priority": dict(priority_rows),
        "by_category": dict(category_rows),
    }

@app.get("/tickets/{ticket_id}/comments", response_model=list[CommentResponse])
def list_comments(
    ticket_id: int,
    ticket: Ticket = Depends(get_ticket_for_user),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
    comments = (
        db.execute(select(Comment).where(Comment.ticket_id == ticket_id).order_by(Comment.created_at.asc()))
        .scalars()
        .all()
    )
    return comments

@app.post("/tickets/{ticket_id}/comments", response_model=CommentResponse, status_code=201)
def create_comment(
    ticket_id: int,
    comment_data: CommentCreate,
    current_user: User = Depends(get_current_user),  # noqa: B008
    ticket: Ticket = Depends(get_ticket_for_user),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
    new_comment = Comment(
        user_id=current_user.id,
        body=comment_data.body,
        ticket_id=ticket_id
    )
    db.add(new_comment)
    db.commit()
    db.refresh(new_comment)
    return new_comment

@app.get("/tickets/{ticket_id}", response_model=TicketResponse)
def get_ticket(
    ticket: Ticket = Depends(get_ticket_for_user),  # noqa: B008
):
    return ticket

@app.post("/tickets/{ticket_id}/attachments", response_model=AttachmentResponse, status_code=201)
async def upload_attachment(
   file: UploadFile = File(...),
    ticket: Ticket = Depends(get_ticket_for_user),  # noqa: B008
    current_user: User = Depends(get_current_user),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
    # 1. Check the file type
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Only PNG, JPEG or PDF files are allowed")

    # 2. Check the file size
    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File is too large (max 5 MB)")

    # 3.a random, safe name (keep the original extension, e.g. ".png")
    extension = Path(file.filename).suffix.lower()
    stored_name= f"{uuid.uuid4().hex}{extension}"
    #4. Save the file
    (UPLOAD_DIR/stored_name).write_bytes(contents)

    # 4. Create a database record for the attachment
    new_attachment = Attachment(
        ticket_id=ticket.id,
        filename=file.filename,
        stored_path=stored_name,
        uploaded_by=current_user.id,
    )
    db.add(new_attachment)
    db.commit()
    db.refresh(new_attachment)

    return new_attachment

@app.get("/attachments/{attachment_id}")
def download_attachment(
    attachment_id: int,
    current_user: User = Depends(get_current_user),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
   # 1. Find the attachment
    attachment = db.get(Attachment, attachment_id)
    if attachment is None:
        raise HTTPException(status_code=404, detail="Attachment not found")
    
    #2.access check: reuse your guard (it raises 403/404 b itself)
    get_ticket_for_user(attachment.ticket_id, current_user=current_user, db=db)
    
    #3.send the file with its filename
    return FileResponse(
        UPLOAD_DIR/attachment.stored_path,
        filename=attachment.filename,
    )
    
@app.get("/tickets/{ticket_id}/attachments", response_model=list[AttachmentResponse])
def list_attachments(
    ticket_id: int,
    ticket: Ticket = Depends(get_ticket_for_user),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
):
    attachments = (
        db.execute(select(Attachment).where(Attachment.ticket_id == ticket_id).order_by(Attachment.created_at.asc()))
        .scalars()
        .all()
    )
    return attachments