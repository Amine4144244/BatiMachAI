"""Transactional email abstraction supporting console logging, Resend HTTP API, and SMTP."""

from __future__ import annotations

import html
import logging
import smtplib
from abc import ABC, abstractmethod
from email.message import EmailMessage

import httpx

from app.core.config import get_settings

logger = logging.getLogger("batimatch.email")

RESEND_API_URL = "https://api.resend.com/emails"


class EmailService(ABC):
    """Abstraction for sending transactional verification e-mails."""

    @abstractmethod
    def send_verification_otp(
        self,
        *,
        to_email: str,
        full_name: str,
        code: str,
        expires_minutes: int,
    ) -> None:
        raise NotImplementedError


def _render_verification_bodies(
    *,
    full_name: str,
    code: str,
    expires_minutes: int,
) -> tuple[str, str, str]:
    subject = f"BatiMatch AI — Votre code de vérification : {code}"
    safe_name = html.escape(full_name.strip() or "Utilisateur")
    safe_code = html.escape(code)

    text_body = (
        f"Bonjour {full_name.strip() or 'Utilisateur'},\n\n"
        f"Voici votre code de vérification BatiMatch AI : {code}\n\n"
        f"Ce code est valable pendant {expires_minutes} minutes.\n"
        "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.\n\n"
        "— L'équipe BatiMatch AI"
    )

    html_body = f"""<!DOCTYPE html>
<html lang="fr">
  <body style="margin:0;padding:24px;background:#F8F9FA;font-family:Inter,Arial,sans-serif;color:#0C0600;">
    <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid rgba(12,6,0,0.08);border-radius:16px;padding:32px;">
      <div style="font-size:16px;font-weight:600;margin-bottom:20px;">
        BatiMatch <span style="color:#F97316;">AI</span>
      </div>
      <h1 style="font-size:20px;font-weight:500;margin:0 0 12px;">Vérifiez votre adresse e-mail</h1>
      <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 24px;">
        Bonjour {safe_name}, utilisez le code à 6 chiffres ci-dessous pour activer l'assistant IA, les demandes de devis (RFQ) et les offres fournisseurs.
      </p>
      <div style="background:#0C0600;color:#FFFFFF;border-radius:12px;padding:18px;text-align:center;font-family:'Geist Mono',monospace;font-size:28px;letter-spacing:8px;font-weight:600;">
        {safe_code}
      </div>
      <p style="font-size:12px;color:#64748B;margin:20px 0 0;">
        Ce code expire dans {expires_minutes} minutes. Ne le partagez avec personne.
      </p>
    </div>
  </body>
</html>"""
    return subject, text_body, html_body


class ConsoleEmailService(EmailService):
    """Development/test email adapter that logs OTPs instead of sending external e-mails."""

    def send_verification_otp(
        self,
        *,
        to_email: str,
        full_name: str,
        code: str,
        expires_minutes: int,
    ) -> None:
        logger.info(
            "Verification OTP for %s (%s): %s (expires in %d min)",
            to_email,
            full_name,
            code,
            expires_minutes,
        )


class ResendEmailService(EmailService):
    """Production email adapter using the Resend REST API."""

    def __init__(self, *, api_key: str, from_email: str, api_url: str = RESEND_API_URL) -> None:
        self.api_key = api_key
        self.from_email = from_email
        self.api_url = api_url

    def send_verification_otp(
        self,
        *,
        to_email: str,
        full_name: str,
        code: str,
        expires_minutes: int,
    ) -> None:
        subject, text_body, html_body = _render_verification_bodies(
            full_name=full_name,
            code=code,
            expires_minutes=expires_minutes,
        )
        with httpx.Client(timeout=10.0) as client:
            response = client.post(
                self.api_url,
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": self.from_email,
                    "to": [to_email],
                    "subject": subject,
                    "text": text_body,
                    "html": html_body,
                },
            )
        if response.status_code >= 400:
            err_msg = response.text[:300]
            try:
                parsed = response.json()
                if isinstance(parsed, dict) and isinstance(parsed.get("message"), str):
                    err_msg = parsed["message"]
            except Exception:
                pass
            logger.error(
                "Resend API failed (status=%s) for %s: %s",
                response.status_code,
                to_email,
                err_msg,
            )
            raise RuntimeError(
                f"Échec Resend ({response.status_code}) : {err_msg}"
            )


class SmtpEmailService(EmailService):
    """SMTP email adapter (e.g., Gmail smtp.gmail.com:587 with an App Password)."""

    def __init__(
        self,
        *,
        host: str,
        port: int,
        username: str,
        password: str,
        from_email: str,
        use_tls: bool = True,
    ) -> None:
        self.host = host
        self.port = port
        self.username = username
        self.password = password
        self.from_email = from_email
        self.use_tls = use_tls

    def send_verification_otp(
        self,
        *,
        to_email: str,
        full_name: str,
        code: str,
        expires_minutes: int,
    ) -> None:
        subject, text_body, html_body = _render_verification_bodies(
            full_name=full_name,
            code=code,
            expires_minutes=expires_minutes,
        )
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = self.from_email
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        try:
            if self.port == 465:
                with smtplib.SMTP_SSL(self.host, self.port, timeout=15) as server:
                    if self.username and self.password:
                        server.login(self.username, self.password)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(self.host, self.port, timeout=15) as server:
                    server.ehlo()
                    if self.use_tls:
                        server.starttls()
                        server.ehlo()
                    if self.username and self.password:
                        server.login(self.username, self.password)
                    server.send_message(msg)
        except (smtplib.SMTPException, OSError) as exc:
            logger.error("SMTP send failed for %s via %s:%s: %s", to_email, self.host, self.port, exc)
            raise RuntimeError(f"Échec SMTP : {exc}") from exc


def get_email_service() -> EmailService:
    settings = get_settings()
    if settings.email_backend == "resend":
        return ResendEmailService(
            api_key=settings.resend_api_key,
            from_email=settings.email_from,
        )
    if settings.email_backend == "smtp":
        return SmtpEmailService(
            host=settings.smtp_host,
            port=settings.smtp_port,
            username=settings.smtp_username,
            password=settings.smtp_password,
            from_email=settings.email_from.strip() or settings.smtp_username.strip(),
            use_tls=settings.smtp_use_tls,
        )
    return ConsoleEmailService()
