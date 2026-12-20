"""Dec 19: the API boots without pandas or lightgbm. Render installs only requirements.txt (numpy is in it now, pandas is not).

Mounting of the market/logistics routers is checked by tests/test_routers_mounted.py (PR #34), not here.
"""
import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]


def test_app_imports_without_pandas_lightgbm():
    code = "import sys; sys.modules['pandas']=sys.modules['lightgbm']=None; import app.main; print('boot ok')"
    env = {**os.environ, "DATABASE_URL": "sqlite://", "JWT_SECRET": "t" * 40}
    out = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert out.returncode == 0 and "boot ok" in out.stdout, out.stderr[-500:]
