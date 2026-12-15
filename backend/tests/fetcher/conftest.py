"""Keep fetcher tests off the network and away from real AI keys loaded from fetcher/.env."""
import ipaddress
import socket

import pytest

AI_ENV = ("ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GROQ_API_KEY", "AI_ORDER", "EC_USE_AI", "UPLOAD_USE_AI",
          "CLAUDE_MODEL", "GEMINI_MODEL", "GROQ_MODEL")
LOCAL_NAMES = {"localhost", "127.0.0.1", "::1", ""}


def _is_local(host) -> bool:
    if isinstance(host, bytes):
        host = host.decode()
    host = str(host or "")
    if host in LOCAL_NAMES:
        return True
    try:
        return ipaddress.ip_address(host.split("%")[0]).is_loopback
    except ValueError:
        return False


@pytest.fixture(autouse=True)
def no_ai_keys(monkeypatch):
    for name in AI_ENV:
        monkeypatch.delenv(name, raising=False)


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    real_connect, real_getaddrinfo = socket.socket.connect, socket.getaddrinfo

    def connect(sock, address):
        if sock.family in (socket.AF_INET, socket.AF_INET6) and not _is_local(address[0]):
            raise OSError(f"test tried to reach the network: {address}")
        return real_connect(sock, address)

    def getaddrinfo(host, *args, **kwargs):
        if not _is_local(host):
            raise OSError(f"test tried to resolve {host!r}")
        return real_getaddrinfo(host, *args, **kwargs)

    monkeypatch.setattr(socket.socket, "connect", connect)
    monkeypatch.setattr(socket, "getaddrinfo", getaddrinfo)
