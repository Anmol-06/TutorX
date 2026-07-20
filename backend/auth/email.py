import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

SMTP_USERNAME = os.getenv("SMTP_USERNAME")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD")
SMTP_SERVER = os.getenv("SMTP_SERVER", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", 465))
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

def send_verification_email_sync(to_email: str, token: str):
    if not SMTP_USERNAME or not SMTP_PASSWORD:
        print("WARNING: SMTP credentials not set. Email not sent.")
        print(f"Verification link: {FRONTEND_URL}/verify-email?token={token}")
        return

    msg = MIMEMultipart("alternative")
    msg["Subject"] = "Verify your TutorX Account"
    msg["From"] = f"TutorX <{SMTP_USERNAME}>"
    msg["To"] = to_email

    verify_url = f"{FRONTEND_URL}/verify-email?token={token}"

    html = f"""
    <html>
      <body>
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <h2>Welcome to TutorX!</h2>
            <p>Thanks for registering. Please click the button below to verify your email address and activate your account.</p>
            <div style="margin: 30px 0;">
                <a href="{verify_url}" style="background-color: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Verify Email</a>
            </div>
            <p>If the button doesn't work, you can also copy and paste the following link into your browser:</p>
            <p><a href="{verify_url}">{verify_url}</a></p>
        </div>
      </body>
    </html>
    """

    part = MIMEText(html, "html")
    msg.attach(part)

    try:
        if SMTP_PORT == 465:
            with smtplib.SMTP_SSL(SMTP_SERVER, SMTP_PORT) as server:
                server.login(SMTP_USERNAME, SMTP_PASSWORD)
                server.sendmail(SMTP_USERNAME, to_email, msg.as_string())
        else:
            with smtplib.SMTP(SMTP_SERVER, SMTP_PORT) as server:
                server.starttls()
                server.login(SMTP_USERNAME, SMTP_PASSWORD)
                server.sendmail(SMTP_USERNAME, to_email, msg.as_string())
    except Exception as e:
        print(f"Failed to send email to {to_email}: {e}")

async def send_verification_email(to_email: str, token: str, background_tasks):
    background_tasks.add_task(send_verification_email_sync, to_email, token)


def send_password_reset_email_sync(to_email: str, token: str):
    if not SMTP_USERNAME or not SMTP_PASSWORD:
        print("WARNING: SMTP credentials not set. Email not sent.")
        print(f"Password reset link: {FRONTEND_URL}/reset-password?token={token}")
        return

    msg = MIMEMultipart("alternative")
    msg["Subject"] = "Reset your TutorX Password"
    msg["From"] = f"TutorX <{SMTP_USERNAME}>"
    msg["To"] = to_email

    reset_url = f"{FRONTEND_URL}/reset-password?token={token}"

    html = f"""
    <html>
      <body>
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <h2>Reset your TutorX password</h2>
            <p>We received a request to reset the password for your account. Click the button below to set a new password. This link expires in 1 hour.</p>
            <div style="margin: 30px 0;">
                <a href="{reset_url}" style="background-color: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Reset Password</a>
            </div>
            <p>If you didn't request a password reset, you can safely ignore this email.</p>
            <p>If the button doesn't work, copy and paste this link into your browser:</p>
            <p><a href="{reset_url}">{reset_url}</a></p>
        </div>
      </body>
    </html>
    """

    part = MIMEText(html, "html")
    msg.attach(part)

    try:
        if SMTP_PORT == 465:
            with smtplib.SMTP_SSL(SMTP_SERVER, SMTP_PORT) as server:
                server.login(SMTP_USERNAME, SMTP_PASSWORD)
                server.sendmail(SMTP_USERNAME, to_email, msg.as_string())
        else:
            with smtplib.SMTP(SMTP_SERVER, SMTP_PORT) as server:
                server.starttls()
                server.login(SMTP_USERNAME, SMTP_PASSWORD)
                server.sendmail(SMTP_USERNAME, to_email, msg.as_string())
    except Exception as e:
        print(f"Failed to send password reset email to {to_email}: {e}")


async def send_password_reset_email(to_email: str, token: str, background_tasks):
    background_tasks.add_task(send_password_reset_email_sync, to_email, token)

