"""Conversation & streaming AI chat endpoints for /app/chat/:conversationId."""

from __future__ import annotations

import json
import logging
import uuid
from collections.abc import Generator
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from app.agent.orchestrator import run_agent_turn
from app.api.deps import get_current_user, require_verified_email
from app.core.database import get_db
from app.core.rate_limit import enforce_rate_limit
from app.models.chat import Conversation, Message
from app.models.identity import User
from app.schemas.chat import (
    ChatMessageInput,
    ConversationCreateRequest,
    ConversationDetailResponse,
    ConversationSummaryResponse,
    ConversationUpdateRequest,
    MessageResponse,
    ProcurementContext,
)

router = APIRouter(prefix="/api/conversations", tags=["conversations"])
log = logging.getLogger(__name__)


def _get_authorized_conversation(
    db: Session,
    conversation_id: uuid.UUID,
    current_user: User,
) -> Conversation:
    conv = db.scalar(
        select(Conversation)
        .where(Conversation.id == conversation_id)
        .options(selectinload(Conversation.messages))
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation introuvable.")
    if conv.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Accès refusé à cette conversation.")
    return conv


def _format_sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.get("", response_model=list[ConversationSummaryResponse])
def list_conversations(
    include_archived: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Conversation).where(Conversation.user_id == current_user.id)
    if not include_archived:
        stmt = stmt.where(Conversation.is_archived.is_(False))

    items = db.scalars(stmt.order_by(Conversation.updated_at.desc()).limit(50)).all()
    return [ConversationSummaryResponse.model_validate(c) for c in items]


@router.post("", response_model=ConversationDetailResponse, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreateRequest,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    initial_text = (payload.initial_message or "").strip()
    title = (payload.title or "").strip() or (
        (initial_text[:72] + ("..." if len(initial_text) > 72 else ""))
        if initial_text
        else "Nouvelle recherche"
    )

    conv = Conversation(
        user_id=current_user.id,
        title=title,
        context_jsonb={"initial_query": initial_text} if initial_text else {},
    )
    db.add(conv)
    db.flush()

    if initial_text:
        db.add(
            Message(
                conversation_id=conv.id,
                role="user",
                content=initial_text,
                structured_blocks=[],
            )
        )

    db.commit()
    db.refresh(conv)
    return ConversationDetailResponse(
        id=conv.id,
        title=conv.title,
        is_archived=conv.is_archived,
        context_jsonb=conv.context_jsonb,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[MessageResponse.model_validate(m) for m in conv.messages],
    )


@router.get("/{conversation_id}", response_model=ConversationDetailResponse)
def get_conversation(
    conversation_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = _get_authorized_conversation(db, conversation_id, current_user)
    return ConversationDetailResponse(
        id=conv.id,
        title=conv.title,
        is_archived=conv.is_archived,
        context_jsonb=conv.context_jsonb,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[MessageResponse.model_validate(m) for m in conv.messages],
    )


@router.patch("/{conversation_id}", response_model=ConversationSummaryResponse)
def update_conversation(
    conversation_id: uuid.UUID,
    payload: ConversationUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = _get_authorized_conversation(db, conversation_id, current_user)
    if payload.title is not None:
        conv.title = payload.title.strip()
    if payload.is_archived is not None:
        conv.is_archived = payload.is_archived
    db.commit()
    db.refresh(conv)
    return ConversationSummaryResponse.model_validate(conv)


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = _get_authorized_conversation(db, conversation_id, current_user)
    db.delete(conv)
    db.commit()


@router.patch("/{conversation_id}/context")
def update_conversation_context(
    conversation_id: uuid.UUID,
    payload: ProcurementContext,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = _get_authorized_conversation(db, conversation_id, current_user)
    merged = dict(conv.context_jsonb or {})
    merged.update(payload.model_dump())
    conv.context_jsonb = merged
    db.commit()
    db.refresh(conv)
    return {"context": conv.context_jsonb}


@router.post(
    "/{conversation_id}/messages",
    dependencies=[Depends(enforce_rate_limit("chat_messages", max_requests=25, window_seconds=60))],
)
def send_chat_message(
    conversation_id: uuid.UUID,
    payload: ChatMessageInput,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    conv = _get_authorized_conversation(db, conversation_id, current_user)

    user_text = (payload.content or "").strip()
    if user_text:
        user_msg = Message(
            conversation_id=conv.id,
            role="user",
            content=user_text,
            structured_blocks=[],
        )
        db.add(user_msg)
        if conv.title == "Nouvelle recherche":
            conv.title = user_text[:72] + ("..." if len(user_text) > 72 else "")
        db.commit()
        db.refresh(conv)
    elif not payload.trigger_pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Le message ne peut pas être vide.",
        )

    if payload.trigger_pending and not user_text:
        # A hero-search message can be picked up by more than one mounted chat
        # view. Claim it for this transaction so only one worker generates its
        # assistant response, including across API processes.
        lock_key = int.from_bytes(conv.id.bytes[:8], "big", signed=True)
        claimed = db.scalar(text("SELECT pg_try_advisory_xact_lock(:key)"), {"key": lock_key})
        if not claimed:
            db.rollback()
            raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                detail="Une réponse est déjà en cours pour cette conversation.")
        latest_role = db.scalar(
            select(Message.role).where(Message.conversation_id == conv.id)
            .order_by(Message.created_at.desc(), Message.id.desc()).limit(1)
        )
        if latest_role != "user":
            db.rollback()
            return StreamingResponse(
                iter([_format_sse("done", {"already_answered": True})]),
                media_type="text/event-stream",
                headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
            )

    history = [
        {"role": m.role, "content": m.content}
        for m in conv.messages
        if m.role in ("user", "assistant") and m.content
    ]

    def event_stream() -> Generator[str, None, None]:
        gen = run_agent_turn(
            db=db,
            conversation=conv,
            history_messages=history,
            current_user=current_user,
            selected_supplier_ids=payload.selected_supplier_ids,
        )
        try:
            while True:
                try:
                    ev = next(gen)
                    yield _format_sse(ev["event"], ev["data"])
                except StopIteration as stop:
                    final_text, blocks, updated_ctx = stop.value
                    conv.context_jsonb = updated_ctx
                    assistant_msg = Message(
                        conversation_id=conv.id,
                        role="assistant",
                        content=final_text,
                        structured_blocks=blocks,
                    )
                    db.add(assistant_msg)
                    db.commit()
                    db.refresh(assistant_msg)
                    yield _format_sse(
                        "done",
                        {
                            "message_id": str(assistant_msg.id),
                            "title": conv.title,
                            "context": updated_ctx,
                        },
                    )
                    break
        except Exception:
            db.rollback()
            log.exception("Chat turn failed")
            yield _format_sse("error", {"detail": "Impossible de traiter la demande pour le moment."})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
