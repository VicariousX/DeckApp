import { useCallback, useEffect, useState } from "react";
import { cosmicInkTemplate, loadTemplates, saveTemplates, type OverlayTemplate } from "../lib/overlayTemplates";
import { deleteTemplateRemote, loadTemplatesRemote, upsertTemplateRemote } from "../lib/overlayTemplateService";

/** Templates that come with the app stay in the list until someone saves their own version. */
function withStarters(list: OverlayTemplate[]): OverlayTemplate[] {
  return list.some((t) => t.id === "cosmic-ink") ? list : [...list, cosmicInkTemplate()];
}

export function useProxyTemplates(enabled: boolean) {
  const [templates, setTemplates] = useState<OverlayTemplate[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void loadTemplatesRemote().then(({ templates: remote, error: failed }) => {
      if (cancelled) return;
      if (failed) setError(`Your templates could not be loaded, so this shows the copy on this device. ${failed}`);
      if (!failed && remote.length) saveTemplates(remote);
      setTemplates(withStarters(!failed && remote.length ? remote : loadTemplates()));
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const save = useCallback(async (template: OverlayTemplate): Promise<string | null> => {
    const { error: failed } = await upsertTemplateRemote(template);
    if (failed) return failed;
    const next = { ...template, updatedAt: new Date().toISOString() };
    setTemplates((all) => {
      const list = all.some((t) => t.id === next.id) ? all.map((t) => (t.id === next.id ? next : t)) : [next, ...all];
      saveTemplates(list);
      return list;
    });
    return null;
  }, []);

  const remove = useCallback(async (id: string): Promise<string | null> => {
    const { error: failed } = await deleteTemplateRemote(id);
    if (failed) return failed;
    setTemplates((all) => {
      const list = all.filter((t) => t.id !== id);
      saveTemplates(list);
      return withStarters(list);
    });
    return null;
  }, []);

  return { templates, error, save, remove };
}
