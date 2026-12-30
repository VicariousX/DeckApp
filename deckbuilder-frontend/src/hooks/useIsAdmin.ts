import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { isCurrentUserAdmin } from "../services/mechanicMarkService";

/** Whether this is the owner's account, as the database sees it. Null until that is known. */
export function useIsAdmin(): boolean | null {
  const { user, loading } = useAuth();
  const id = user?.id;
  const [known, setKnown] = useState<{ id: string; admin: boolean } | null>(null);
  useEffect(() => {
    if (!id) return;
    let gone = false;
    void isCurrentUserAdmin(id).then((admin) => {
      if (!gone) setKnown({ id, admin });
    });
    return () => {
      gone = true;
    };
  }, [id]);
  if (!id) return loading ? null : false;
  return known?.id === id ? known.admin : null;
}
