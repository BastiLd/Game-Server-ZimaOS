"""Fake docker.errors for local UI development (no Docker daemon needed)."""


class DockerException(Exception):
    pass


class APIError(DockerException):
    def __init__(self, message="", explanation=None):
        super().__init__(message)
        self.explanation = explanation or message


class NotFound(APIError):
    pass
