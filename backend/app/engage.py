from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import models
from app.auth import get_current_user
from app.database import get_db

router = APIRouter(prefix="/engage", tags=["Engage"])

KINDS = {"post", "poll", "appreciation"}
BADGES = [
    "Great work",
    "Team player",
    "Above and beyond",
    "Helpful",
    "Innovative",
    "Problem solver",
]


class PostCreate(BaseModel):
    kind: str = "post"
    content: str = Field(min_length=1, max_length=2000)
    options: list[str] | None = None
    recipient_employee_id: int | None = None
    badge: str | None = None


class VoteRequest(BaseModel):
    option_id: int


class CommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=1000)


def iso_utc(value: datetime | None) -> str | None:
    return value.isoformat() + "Z" if value else None


def is_admin(user: models.User) -> bool:
    return user.role.lower() == "admin"


def author_info(user: models.User | None, employee: models.Employee | None) -> dict:
    if user is None:
        return {"id": None, "name": "Former employee", "designation": None}
    designation = employee.designation if employee else None
    if not designation and is_admin(user):
        designation = "HR Admin"
    return {"id": user.id, "name": user.name, "designation": designation}


def build_posts(db: Session, posts: list[models.Post], me: models.User) -> list[dict]:
    if not posts:
        return []

    post_ids = [p.id for p in posts]
    user_ids = {p.author_id for p in posts}
    users = {u.id: u for u in db.query(models.User).filter(models.User.id.in_(user_ids))}
    employees_by_user = {
        e.user_id: e
        for e in db.query(models.Employee).filter(models.Employee.user_id.in_(user_ids))
    }

    recipient_ids = {p.recipient_employee_id for p in posts if p.recipient_employee_id}
    recipients = (
        {e.id: e for e in db.query(models.Employee).filter(models.Employee.id.in_(recipient_ids))}
        if recipient_ids
        else {}
    )

    options: dict[int, list[models.PollOption]] = {}
    for o in (
        db.query(models.PollOption)
        .filter(models.PollOption.post_id.in_(post_ids))
        .order_by(models.PollOption.position)
    ):
        options.setdefault(o.post_id, []).append(o)

    vote_counts = dict(
        db.query(models.PollVote.option_id, func.count(models.PollVote.id))
        .filter(models.PollVote.post_id.in_(post_ids))
        .group_by(models.PollVote.option_id)
        .all()
    )
    my_votes = {
        v.post_id: v.option_id
        for v in db.query(models.PollVote).filter(
            models.PollVote.post_id.in_(post_ids), models.PollVote.user_id == me.id
        )
    }
    like_counts = dict(
        db.query(models.PostLike.post_id, func.count(models.PostLike.id))
        .filter(models.PostLike.post_id.in_(post_ids))
        .group_by(models.PostLike.post_id)
        .all()
    )
    my_likes = {
        l.post_id
        for l in db.query(models.PostLike).filter(
            models.PostLike.post_id.in_(post_ids), models.PostLike.user_id == me.id
        )
    }
    comment_counts = dict(
        db.query(models.PostComment.post_id, func.count(models.PostComment.id))
        .filter(models.PostComment.post_id.in_(post_ids))
        .group_by(models.PostComment.post_id)
        .all()
    )

    result = []
    for p in posts:
        item = {
            "id": p.id,
            "kind": p.kind,
            "content": p.content,
            "badge": p.badge,
            "created_at": iso_utc(p.created_at),
            "author": author_info(users.get(p.author_id), employees_by_user.get(p.author_id)),
            "recipient": None,
            "poll": None,
            "like_count": like_counts.get(p.id, 0),
            "liked_by_me": p.id in my_likes,
            "comment_count": comment_counts.get(p.id, 0),
            "can_delete": p.author_id == me.id or is_admin(me),
        }

        if p.recipient_employee_id and p.recipient_employee_id in recipients:
            r = recipients[p.recipient_employee_id]
            item["recipient"] = {
                "employee_id": r.id,
                "name": f"{r.first_name} {r.last_name}",
                "designation": r.designation,
            }

        if p.kind == "poll":
            poll_options = options.get(p.id, [])
            item["poll"] = {
                "options": [
                    {"id": o.id, "text": o.text, "votes": vote_counts.get(o.id, 0)}
                    for o in poll_options
                ],
                "total_votes": sum(vote_counts.get(o.id, 0) for o in poll_options),
                "my_option_id": my_votes.get(p.id),
            }

        result.append(item)

    return result


def get_post_or_404(db: Session, post_id: int) -> models.Post:
    post = db.query(models.Post).filter(models.Post.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    return post


# ---------------- Feed ----------------

@router.get("/meta")
def engage_meta(current_user: models.User = Depends(get_current_user)):
    return {"badges": BADGES}


@router.get("/feed")
def get_feed(
    before_id: int | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.Post)
    if before_id is not None:
        query = query.filter(models.Post.id < before_id)
    posts = query.order_by(models.Post.id.desc()).limit(limit + 1).all()

    has_more = len(posts) > limit
    posts = posts[:limit]
    return {"posts": build_posts(db, posts, current_user), "has_more": has_more}


@router.post("/posts")
def create_post(
    body: PostCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if body.kind not in KINDS:
        raise HTTPException(status_code=422, detail="Post type must be post, poll or appreciation")

    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=422, detail="Please write something")

    option_texts: list[str] = []
    recipient = None
    badge = None

    if body.kind == "poll":
        seen = set()
        for raw in body.options or []:
            text = raw.strip()
            if not text:
                continue
            if len(text) > 100:
                raise HTTPException(status_code=422, detail="Poll options must be 100 characters or fewer")
            if text.lower() in seen:
                raise HTTPException(status_code=422, detail="Poll options must be different from each other")
            seen.add(text.lower())
            option_texts.append(text)
        if not 2 <= len(option_texts) <= 6:
            raise HTTPException(status_code=422, detail="A poll needs between 2 and 6 options")

    if body.kind == "appreciation":
        if body.recipient_employee_id is None:
            raise HTTPException(status_code=422, detail="Choose who you want to appreciate")
        recipient = (
            db.query(models.Employee)
            .filter(
                models.Employee.id == body.recipient_employee_id,
                models.Employee.status == "Active",
            )
            .first()
        )
        if not recipient:
            raise HTTPException(status_code=404, detail="Employee not found")
        if recipient.user_id == current_user.id:
            raise HTTPException(status_code=422, detail="You can't appreciate yourself")
        if body.badge is not None:
            if body.badge not in BADGES:
                raise HTTPException(status_code=422, detail="Unknown appreciation badge")
            badge = body.badge

    post = models.Post(
        author_id=current_user.id,
        kind=body.kind,
        content=content,
        recipient_employee_id=recipient.id if recipient else None,
        badge=badge,
        created_at=datetime.utcnow(),
    )
    db.add(post)
    db.flush()

    for position, text in enumerate(option_texts):
        db.add(models.PollOption(post_id=post.id, text=text, position=position))

    db.commit()
    db.refresh(post)
    return build_posts(db, [post], current_user)[0]


@router.delete("/posts/{post_id}")
def delete_post(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    post = get_post_or_404(db, post_id)
    if post.author_id != current_user.id and not is_admin(current_user):
        raise HTTPException(status_code=403, detail="You can only delete your own posts")

    for model in (models.PollVote, models.PollOption, models.PostLike, models.PostComment):
        db.query(model).filter(model.post_id == post_id).delete()
    db.delete(post)
    db.commit()
    return {"message": "Post deleted"}


# ---------------- Reactions, votes, comments ----------------

@router.post("/posts/{post_id}/like")
def toggle_like(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    get_post_or_404(db, post_id)
    existing = (
        db.query(models.PostLike)
        .filter(models.PostLike.post_id == post_id, models.PostLike.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
        liked = False
    else:
        db.add(models.PostLike(post_id=post_id, user_id=current_user.id))
        liked = True
    db.commit()

    count = db.query(models.PostLike).filter(models.PostLike.post_id == post_id).count()
    return {"liked": liked, "like_count": count}


@router.post("/posts/{post_id}/vote")
def vote(
    post_id: int,
    body: VoteRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    post = get_post_or_404(db, post_id)
    if post.kind != "poll":
        raise HTTPException(status_code=422, detail="This post is not a poll")

    option = (
        db.query(models.PollOption)
        .filter(models.PollOption.id == body.option_id, models.PollOption.post_id == post_id)
        .first()
    )
    if not option:
        raise HTTPException(status_code=404, detail="Option not found")

    existing = (
        db.query(models.PollVote)
        .filter(models.PollVote.post_id == post_id, models.PollVote.user_id == current_user.id)
        .first()
    )
    if existing:
        existing.option_id = option.id  # voters may change their mind
    else:
        db.add(models.PollVote(post_id=post_id, option_id=option.id, user_id=current_user.id))
    db.commit()

    return build_posts(db, [post], current_user)[0]


@router.get("/posts/{post_id}/comments")
def list_comments(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    get_post_or_404(db, post_id)
    comments = (
        db.query(models.PostComment)
        .filter(models.PostComment.post_id == post_id)
        .order_by(models.PostComment.id)
        .all()
    )
    user_ids = {c.author_id for c in comments}
    users = (
        {u.id: u for u in db.query(models.User).filter(models.User.id.in_(user_ids))}
        if user_ids
        else {}
    )
    return [
        {
            "id": c.id,
            "content": c.content,
            "created_at": iso_utc(c.created_at),
            "author": {"id": c.author_id, "name": users[c.author_id].name if c.author_id in users else "Former employee"},
            "can_delete": c.author_id == current_user.id or is_admin(current_user),
        }
        for c in comments
    ]


@router.post("/posts/{post_id}/comments")
def add_comment(
    post_id: int,
    body: CommentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    get_post_or_404(db, post_id)
    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=422, detail="Please write a comment")

    comment = models.PostComment(
        post_id=post_id,
        author_id=current_user.id,
        content=content,
        created_at=datetime.utcnow(),
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return {
        "id": comment.id,
        "content": comment.content,
        "created_at": iso_utc(comment.created_at),
        "author": {"id": current_user.id, "name": current_user.name},
        "can_delete": True,
    }


@router.delete("/comments/{comment_id}")
def delete_comment(
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    comment = db.query(models.PostComment).filter(models.PostComment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    if comment.author_id != current_user.id and not is_admin(current_user):
        raise HTTPException(status_code=403, detail="You can only delete your own comments")
    db.delete(comment)
    db.commit()
    return {"message": "Comment deleted"}
