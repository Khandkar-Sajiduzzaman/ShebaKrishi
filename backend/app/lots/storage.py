"""Photo store. Local folder for dev and tests; Supabase Storage adapter comes next (Render disk is ephemeral)."""
from pathlib import Path

from ..config import settings


class LocalStore:
    def __init__(self, root: str):
        self.root = Path(root)

    def put(self, key: str, data: bytes) -> None:
        path = (self.root / key).resolve()
        if self.root.resolve() not in path.parents:  # keys are server-made; belt and braces against traversal
            raise ValueError("bad key")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def read(self, key: str) -> bytes:
        path = (self.root / key).resolve()
        if self.root.resolve() not in path.parents:
            raise ValueError("bad key")
        return path.read_bytes()

    def url(self, key: str) -> str | None:
        return None  # shortcut: no public URL locally; the Supabase adapter returns a 15-minute signed URL


store = LocalStore(settings.photo_dir)
