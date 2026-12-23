"""Conversation & streaming AI chat endpoints for /app/chat/:conversationId."""

from __future__ import annotations

import json
import logging
import uuid
from copy import deepcopy
from collections.abc import AsyncGenerator, Generator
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
from app.models.catalogue import Product, Supplier, VerificationStatus
from app.models.identity import User
from app.services.category_images import category_image_url
from app.services.media import load_media_urls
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


def _message_responses_with_source_details(db: Session, messages: list[Message]) -> list[MessageResponse]:
    responses = [MessageResponse.model_validate(message) for message in messages]
    missing_product_ids: set[uuid.UUID] = set()
    missing_supplier_ids: set[uuid.UUID] = set()
    for response in responses:
        for block in response.structured_blocks:
            if block.get("type") != "sources":
                continue
            for source in block.get("data", {}).get("items", []):
                if not source.get("image_url") and source.get("product_id"):
                    try:
                        missing_product_ids.add(uuid.UUID(source["product_id"]))
                    except (ValueError, TypeError):
                        pass
                if "supplier_verified" not in source and source.get("supplier_id"):
                    try:
                        missing_supplier_ids.add(uuid.UUID(source["supplier_id"]))
                    except (ValueError, TypeError):
                        pass

    if not missing_product_ids and not missing_supplier_ids:
        return responses
    images: dict[str, str] = {}
    if missing_product_ids:
        products = db.scalars(
            select(Product).where(Product.id.in_(missing_product_ids)).options(selectinload(Product.category))
        ).all()
        media_urls = load_media_urls(db, (p.category.image_file_id for p in products if p.category))
        images = {str(p.id): category_image_url(p.category, media_urls) for p in products if p.category}
    suppliers = db.scalars(select(Supplier).where(Supplier.id.in_(missing_supplier_ids))).all() if missing_supplier_ids else []
    supplier_details = {
        str(supplier.id): {
            "supplier_name": supplier.name,
            "supplier_type": supplier.supplier_type,
            "supplier_city": supplier.city,
            "supplier_verified": supplier.verification_status == VerificationStatus.VERIFIED,
        }
        for supplier in suppliers
    }
    for response in responses:
        response.structured_blocks = deepcopy(response.structured_blocks)
        for block in response.structured_blocks:
            if block.get("type") == "sources":
                for source in block.get("data", {}).get("items", []):
                    if not source.get("image_url"):
                        source["image_url"] = images.get(source.get("product_id"))
                    for key, value in supplier_details.get(source.get("supplier_id"), {}).items():
                        source.setdefault(key, value)
    return responses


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
    initial_msg: Message | None = None

    if initial_text:
        db.flush()
        initial_msg = Message(
            conversation_id=conv.id,
            role="user",
            content=initial_text,
            structured_blocks=[],
        )
        db.add(initial_msg)

    # Flush once so PostgreSQL RETURNING populates defaults/timestamps, build the
    # response before commit() expires attributes, and avoid extra refresh/lazy SELECTs.
    db.flush()
    response = ConversationDetailResponse(
        id=conv.id,
        title=conv.title,
        is_archived=conv.is_archived,
        context_jsonb=conv.context_jsonb,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[MessageResponse.model_validate(initial_msg)] if initial_msg else [],
    )
    db.commit()
    return response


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
        messages=_message_responses_with_source_details(db, conv.messages),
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
async def send_chat_message(
    conversation_id: uuid.UUID,
    payload: ChatMessageInput,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    conv = _get_authorized_conversation(db, conversation_id, current_user)

    user_text = (payload.content or "").strip()
    if not user_text and not payload.trigger_pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Le message ne peut pas être vide.",
        )

    # Keep one transaction and conversation lock through generation. A retry
    # cannot insert a second user message while the first answer is streaming.
    lock_key = int.from_bytes(conv.id.bytes[:8], "big", signed=True)
    claimed = db.scalar(text("SELECT pg_try_advisory_xact_lock(:key)"), {"key": lock_key})
    if not claimed:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="Une réponse est déjà en cours pour cette conversation.")

    if user_text:
        previous_user = None
        if payload.request_id:
            previous_user = db.scalar(select(Message).where(
                Message.conversation_id == conv.id,
                Message.role == "user",
                Message.request_id == payload.request_id,
            ))
        if previous_user:
            if previous_user.content != user_text:
                db.rollback()
                raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                    detail="Identifiant de demande déjà utilisé pour un autre message.")
            previous_answer = db.scalar(select(Message).where(
                Message.conversation_id == conv.id,
                Message.role == "assistant",
                Message.request_id == payload.request_id,
            ))
            if previous_answer:
                db.rollback()
                return StreamingResponse(
                    iter([_format_sse("done", {"already_answered": True,
                                               "message_id": str(previous_answer.id)})]),
                    media_type="text/event-stream",
                    headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
                )
            latest_id = db.scalar(select(Message.id).where(Message.conversation_id == conv.id)
                                  .order_by(Message.created_at.desc(), Message.id.desc()).limit(1))
            if latest_id != previous_user.id:
                db.rollback()
                raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                    detail="Cette demande ne peut plus être reprise après un autre message.")
        else:
            db.add(Message(
                conversation_id=conv.id,
                role="user",
                request_id=payload.request_id,
                content=user_text,
                structured_blocks=[],
            ))
            if conv.title == "Nouvelle recherche":
                conv.title = user_text[:72] + ("..." if len(user_text) > 72 else "")
            db.flush()
    else:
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
        for m in db.scalars(select(Message).where(Message.conversation_id == conv.id)
                            .order_by(Message.created_at, Message.id)).all()
        if m.role in ("user", "assistant") and m.content
    ]

    async def event_stream() -> AsyncGenerator[str, None]:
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
                    ev = await gen.__anext__()
                    if ev["event"] == "done":
                        # Final event from the agent turn: persist assistant message
                        conv.context_jsonb = ev["data"]["context"]
                        assistant_msg = Message(
                            conversation_id=conv.id,
                            role="assistant",
                            request_id=payload.request_id if user_text else None,
                            content=ev["data"]["text"],
                            structured_blocks=ev["data"]["blocks"],
                        )
                        db.add(assistant_msg)
                        db.commit()
                        db.refresh(assistant_msg)
                        yield _format_sse(
                            "done",
                            {
                                "message_id": str(assistant_msg.id),
                                "title": conv.title,
                                "context": ev["data"]["context"],
                            },
                        )
                        break
                    yield _format_sse(ev["event"], ev["data"])
                except StopAsyncIteration:
                    # Generator exited without a final done event (should not happen).
                    break
        except Exception:
            if user_text:
                # Keep the submitted message for a retry with the same key.
                try:
                    db.commit()
                except Exception:
                    db.rollback()
            else:
                db.rollback()
            log.exception("Chat turn failed")
            yield _format_sse("error", {"detail": "Impossible de traiter la demande pour le moment."})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
