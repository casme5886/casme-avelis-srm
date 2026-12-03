"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Copy, ExternalLink, GripVertical, Plus, Trash2 } from "lucide-react";
import {
  setStorePageEnabledAction,
  updateStorePageAction,
} from "@/lib/actions/admin";
import { useToast } from "@/lib/hooks/use-toast";
import { useTranslation } from "@/lib/i18n/language-context";
import { STORE_PLATFORMS, type StoreLink } from "@/lib/store-page/platforms";

const input =
  "h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30";

/** Chekdagi QR ochadigan do'kon sahifasi: tavsif va ijtimoiy tarmoq havolalari. */
export function StorePageEditor({
  url,
  initialBio,
  initialLinks,
  initialEnabled = true,
}: {
  url: string | null;
  initialBio: string;
  initialLinks: StoreLink[];
  initialEnabled?: boolean;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [bio, setBio] = useState(initialBio);
  const [links, setLinks] = useState<
    { platform: string; url: string; label: string }[]
  >(
    initialLinks.map((l) => ({
      platform: l.platform,
      url: l.url,
      label: l.label ?? "",
    })),
  );
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [toggling, setToggling] = useState(false);

  async function toggle() {
    const v = !enabled;
    setEnabled(v);
    setToggling(true);
    const r = await setStorePageEnabledAction(v);
    setToggling(false);
    if ("error" in r) {
      setEnabled(!v);
      showToast(r.error, "error");
    } else showToast(v ? t("sp_on_toast") : t("sp_off_toast"), "success");
  }

  async function save() {
    setSaving(true);
    const r = await updateStorePageAction({
      bio,
      links: links.filter((l) => l.url.trim()),
    });
    setSaving(false);
    if ("error" in r) showToast(r.error, "error");
    else showToast(t("saved"), "success");
  }

  function move(i: number, d: -1 | 1) {
    setLinks((ls) => {
      const j = i + d;
      if (j < 0 || j >= ls.length) return ls;
      const n = [...ls];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  }

  return (
    <section className="overflow-hidden rounded-[28px] bg-surface">
      <div
        className={`flex items-start gap-3 px-5 py-4 ${enabled ? "border-b border-ink/[0.06]" : ""}`}
      >
        <div className="min-w-0 flex-1">
          <h2 className="text-[20px] font-bold text-ink">{t("sp_title")}</h2>
          <p className="mt-1 text-[13px] leading-snug text-warm-gray">
            {enabled ? t("sp_hint") : t("sp_off_hint")}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={t("sp_title")}
          disabled={toggling}
          onClick={toggle}
          className={`relative mt-1 h-8 w-14 shrink-0 rounded-full transition-colors ${enabled ? "bg-rose" : "bg-ink/15"}`}
        >
          <span
            className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${enabled ? "left-7" : "left-1"}`}
          />
        </button>
      </div>
      {enabled && (
        <div className="space-y-3 p-4">
          {url && (
            <div className="flex items-center gap-2 rounded-2xl bg-rose/[0.06] px-4 py-3">
              <span className="min-w-0 flex-1 truncate font-data text-[14px] text-rose">
                {url.replace(/^https?:\/\//, "")}
              </span>
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard
                    ?.writeText(url)
                    .then(() => showToast(t("sp_copied"), "success"))
                }
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-rose"
                aria-label="copy"
              >
                <Copy size={16} />
              </button>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-rose"
                aria-label="open"
              >
                <ExternalLink size={16} />
              </a>
            </div>
          )}

          <label className="block">
            <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">
              {t("sp_bio")}
            </span>
            <input
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={200}
              placeholder={t("sp_bio_ph")}
              className={input}
            />
          </label>

          <div className="space-y-2.5">
            {links.map((l, i) => {
              const p = STORE_PLATFORMS.find((x) => x.id === l.platform);
              return (
                <div key={i} className="rounded-2xl border border-ink/10 p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <div className="flex flex-col">
                      <button
                        type="button"
                        onClick={() => move(i, -1)}
                        className="text-warm-gray disabled:opacity-30"
                        disabled={i === 0}
                        aria-label="up"
                      >
                        <GripVertical size={16} />
                      </button>
                    </div>
                    <span className="flex-1 text-[15px] font-semibold text-ink">
                      {p?.name ?? l.platform}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setLinks((ls) => ls.filter((_, j) => j !== i))
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-600"
                      aria-label={t("delete")}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <input
                    value={l.url}
                    onChange={(e) =>
                      setLinks((ls) =>
                        ls.map((x, j) =>
                          j === i ? { ...x, url: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder={p?.placeholder}
                    className={input}
                  />
                  <input
                    value={l.label}
                    onChange={(e) =>
                      setLinks((ls) =>
                        ls.map((x, j) =>
                          j === i ? { ...x, label: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder={`${t("sp_button_text")} (${p?.name ?? ""})`}
                    maxLength={60}
                    className={`${input} mt-2 h-12 text-[15px]`}
                  />
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setPicker(true)}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-rose/30 text-[16px] font-semibold text-rose"
          >
            <Plus size={20} /> {t("sp_add_link")}
          </button>

          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="h-14 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-60"
          >
            {saving ? t("saving") : t("sp_save")}
          </button>
        </div>
      )}

      {picker &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40"
            onClick={() => setPicker(false)}
          >
            <div
              className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-t-[36px] bg-surface pt-6 animate-slide-up"
              style={{
                paddingBottom: "max(env(safe-area-inset-bottom), 1rem)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <p className="pb-3 text-center text-[20px] font-bold text-ink">
                {t("sp_add_link")}
              </p>
              <div className="grid flex-1 grid-cols-2 gap-2 overflow-y-auto px-4">
                {STORE_PLATFORMS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setLinks((ls) => [
                        ...ls,
                        { platform: p.id, url: "", label: "" },
                      ]);
                      setPicker(false);
                    }}
                    className="h-14 rounded-2xl bg-ink/[0.05] px-3 text-[15px] font-semibold text-ink"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="px-4 pt-3">
                <button
                  type="button"
                  onClick={() => setPicker(false)}
                  className="h-14 w-full rounded-2xl bg-ink/[0.05] text-[17px] font-semibold text-ink/80"
                >
                  {t("close")}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
