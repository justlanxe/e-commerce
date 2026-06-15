"""
Email utilities for sending notifications to users.
"""

from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.utils.html import strip_tags
from django.conf import settings
import logging

logger = logging.getLogger(__name__)


def send_welcome_email(user):
    """
    Send a welcome email to a newly registered user.
    
    Args:
        user: Django User object
    
    Returns:
        bool: True if email was sent successfully, False otherwise
    """
    try:
        subject = 'Welcome to KST Merchandising!'
        
        # Render HTML email template
        html_message = render_to_string('emails/welcome.html', {
            'user': user,
            'site_name': 'KST Merchandising',
        })
        
        # Create plain text version
        plain_message = strip_tags(html_message)
        
        # Send email
        send_mail(
            subject=subject,
            message=plain_message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            html_message=html_message,
            fail_silently=False,
        )
        
        logger.info(f"Welcome email sent successfully to {user.email}")
        return True
        
    except Exception as e:
        logger.error(f"Failed to send welcome email to {user.email}: {str(e)}")
        return False


def send_login_notification_email(user):
    """
    Send a login notification email to a user.
    
    Args:
        user: Django User object
    
    Returns:
        bool: True if email was sent successfully, False otherwise
    """
    try:
        subject = 'New Login Detected - KST Merchandising'
        
        # Render HTML email template
        html_message = render_to_string('emails/login_notification.html', {
            'user': user,
            'site_name': 'KST Merchandising',
        })
        
        # Create plain text version
        plain_message = strip_tags(html_message)
        
        # Send email
        send_mail(
            subject=subject,
            message=plain_message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            html_message=html_message,
            fail_silently=False,
        )
        
        logger.info(f"Login notification email sent successfully to {user.email}")
        return True
        
    except Exception as e:
        logger.error(f"Failed to send login notification to {user.email}: {str(e)}")
        return False


def send_verification_email_firebase(email: str, verification_link: str):
    """
    Send Firebase email verification email.
    
    Args:
        email: Recipient email address
        verification_link: Firebase-generated verification link
    
    Returns:
        bool: True if email sent successfully
    """
    try:
        subject = 'Verify your KST Merchandising email address'
        
        html_message = render_to_string('emails/email_verification.html', {
            'email': email,
            'verification_link': verification_link,
            'site_name': 'KST Merchandising',
        })
        
        plain_message = strip_tags(html_message)
        
        send_mail(
            subject=subject,
            message=plain_message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[email],
            html_message=html_message,
            fail_silently=False,
        )
        
        logger.info(f"Verification email sent successfully to {email}")
        return True
        
    except Exception as e:
        logger.error(f"Failed to send verification email to {email}: {str(e)}")
        return False


def _find_logo_path():
    """Return a Path to the KST logo file, or None if not found."""
    from pathlib import Path
    candidates = [
        Path(__file__).resolve().parent.parent.parent / 'client' / 'src' / 'assets' / 'KST LOGO.png',
        Path(__file__).resolve().parent.parent / 'static' / 'KST_LOGO.png',
    ]
    for p in candidates:
        if p.exists():
            return p
    return None


def send_password_reset_email(email: str, reset_link: str):
    """
    Send a branded password reset email containing a Firebase reset link.
    The KST logo is embedded as a CID inline attachment using Python's
    native MIME library (compatible with Django 6.0+).

    Args:
        email: Recipient email address
        reset_link: Firebase-generated password reset link

    Returns:
        bool: True if email sent successfully
    """
    from email.mime.multipart import MIMEMultipart
    from email.mime.text import MIMEText
    from email.mime.image import MIMEImage
    from django.core.mail import get_connection

    try:
        subject = 'Reset Your Password - KST Merchandising'
        logo_path = _find_logo_path()
        logo_cid = 'kst_logo'

        html_message = render_to_string('emails/password_reset.html', {
            'email': email,
            'reset_link': reset_link,
            'site_name': 'KST Merchandising',
            'logo_cid': logo_cid if logo_path else None,
        })
        plain_message = strip_tags(html_message)

        # Build multipart/related so the logo CID resolves inside the HTML
        msg_root = MIMEMultipart('related')
        msg_root['Subject'] = subject
        msg_root['From'] = settings.DEFAULT_FROM_EMAIL
        msg_root['To'] = email

        msg_alt = MIMEMultipart('alternative')
        msg_alt.attach(MIMEText(plain_message, 'plain', 'utf-8'))
        msg_alt.attach(MIMEText(html_message, 'html', 'utf-8'))
        msg_root.attach(msg_alt)

        if logo_path:
            with open(logo_path, 'rb') as f:
                logo_mime = MIMEImage(f.read())
            logo_mime['Content-ID'] = f'<{logo_cid}>'
            logo_mime.add_header('Content-Disposition', 'inline', filename='kst_logo.png')
            msg_root.attach(logo_mime)

        # Send through Django's configured email backend
        connection = get_connection(fail_silently=False)
        connection.open()
        connection.connection.sendmail(
            settings.DEFAULT_FROM_EMAIL,
            [email],
            msg_root.as_string(),
        )
        connection.close()

        logger.info(f"Password reset email sent successfully to {email}")
        return True

    except Exception as e:
        logger.error(f"Failed to send password reset email to {email}: {str(e)}")
        return False


def send_email_change_verification_email(user, new_email: str, verification_link: str):
    """
    Send a verification email to confirm changing account email address.

    Args:
        user: Django User object requesting the email change
        new_email: Target new email address
        verification_link: Signed backend confirmation link

    Returns:
        bool: True if email sent successfully
    """
    try:
        subject = 'Confirm your new email address - KST Merchandising'

        html_message = render_to_string('emails/email_change_verification.html', {
            'user': user,
            'new_email': new_email,
            'verification_link': verification_link,
            'site_name': 'KST Merchandising',
        })

        plain_message = strip_tags(html_message)

        send_mail(
            subject=subject,
            message=plain_message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[new_email],
            html_message=html_message,
            fail_silently=False,
        )

        logger.info(f"Email change verification sent successfully to {new_email} for user {user.id}")
        return True

    except Exception as e:
        logger.error(f"Failed to send email change verification to {new_email}: {str(e)}")
        return False
