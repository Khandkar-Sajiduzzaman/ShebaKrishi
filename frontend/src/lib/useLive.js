import { useEffect, useState } from "react";
import { api, apiEnabled } from "./api";
import { useSession } from "./session";

// GET `path` with the login token. path = null waits (use it while the path depends on an earlier answer).
// A 401 means the login ran out, so log out and the guard sends the user to /login.
export function useLive(path) {
  const { session, logout } = useSession();
  const token = session?.token;
  const [tries, setTries] = useState(0);
  const key = `${path}#${tries}`;
  const [res, setRes] = useState({ key: null });

  useEffect(() => {
    if (!path || !token || !apiEnabled()) return;
    let stale = false;
    api(path, { token })
      .then((data) => !stale && setRes({ key, data }))
      .catch((error) => {
        if (stale) return;
        if (error.status === 401) logout();
        setRes({ key, error });
      });
    return () => {
      stale = true;
    };
  }, [path, token, key, logout]);

  const mine = res.key === key ? res : {};
  return { data: mine.data ?? null, error: mine.error ?? null, loading: !!path && res.key !== key, reload: () => setTries((n) => n + 1) };
}
