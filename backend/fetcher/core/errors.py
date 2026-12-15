from fastapi import HTTPException


class FetchError(Exception):
    def __init__(self, message: str, status_code: int = 500):
        super().__init__(message)
        self.status_code = status_code


def to_http_exception(e: FetchError) -> HTTPException:
    return HTTPException(status_code=e.status_code, detail=str(e))
