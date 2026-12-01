from datetime import timedelta
from django.conf import settings
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.tokens import AccessToken


class CookieJWTAuthentication(JWTAuthentication):
    """Authenticate via Authorization Bearer header or HttpOnly access_token cookie.
    Rejects tokens marked with 2fa_pending=True on normal endpoints.
    """

    def authenticate(self, request):
        header = self.get_header(request)
        if header is not None:
            raw_token = self.get_raw_token(header)
        else:
            raw_token = request.COOKIES.get("access_token")
            if raw_token is not None:
                raw_token = raw_token.encode("utf-8")

        if raw_token is None:
            return None

        validated_token = self.get_validated_token(raw_token)
        if validated_token.get("2fa_pending"):
            raise InvalidToken("2FA verification required")

        return self.get_user(validated_token), validated_token


def create_2fa_pending_token(user) -> str:
    """Issue a short-lived token scoped strictly to 2FA verification."""
    token = AccessToken.for_user(user)
    token.set_exp(lifetime=timedelta(minutes=5))
    token["2fa_pending"] = True
    return str(token)


def set_auth_cookies(response, refresh) -> None:
    """Attach HttpOnly JWT cookies to a DRF Response."""
    is_secure = not settings.DEBUG
    response.set_cookie(
        key="access_token",
        value=str(refresh.access_token),
        max_age=3600,
        httponly=True,
        secure=is_secure,
        samesite="Lax",
        path="/",
    )
    response.set_cookie(
        key="refresh_token",
        value=str(refresh),
        max_age=86400,
        httponly=True,
        secure=is_secure,
        samesite="Lax",
        path="/api/auth/",
    )
    response.delete_cookie("tfa_pending_token", path="/api/")


def set_2fa_pending_cookie(response, pending_token: str) -> None:
    """Attach short-lived HttpOnly 2FA pending cookie."""
    is_secure = not settings.DEBUG
    response.set_cookie(
        key="tfa_pending_token",
        value=pending_token,
        max_age=300,
        httponly=True,
        secure=is_secure,
        samesite="Lax",
        path="/api/",
    )


def clear_auth_cookies(response) -> None:
    """Remove all auth cookies on logout."""
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/api/auth/")
    response.delete_cookie("tfa_pending_token", path="/api/")
