"use client";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  House,
  Images,
  Trophy,
  UsersRound,
  Folder,
  CloudDownload,
  Menu,
  Image as ImageIcon,
  Save,
  Plus,
  Trash2,
  Pencil,
  ArrowUpRight,
  ArrowLeft,
  Upload,
  Check,
  Loader2,
  X,
  FileText,
  Search,
} from "lucide-react";
import {
  kindLabels,
  type Settings,
  type SettingsDoc,
  type Work,
  type Achievement,
  type MediaItem,
} from "@/lib/types";
import { slugify, safeUrl } from "@/lib/validation";
import { MAX_UPLOAD_BYTES } from "@/lib/security";
import { coverSource } from "@/lib/presentation";
import { CMSSelect, CMSDialog, MediaPicker } from "./cms/controls";
import { WebsiteTransfer } from "./cms/website-transfer";
import {
  AdminRequestError,
  type AdminErrorCode,
  type FieldErrors,
} from "@/lib/admin-errors";
type Props = {
  generation: string;
  initialSection?: string;
  user: { name: string; email: string };
  settings: SettingsDoc;
  works: Work[];
  achievements: Achievement[];
  media: MediaItem[];
};
type Section =
  "hero" | "about" | "works" | "achievements" | "contact" | "media" | "backup";
type Entry = Work | Achievement;
const nav = [
  { id: "hero", label: "Beranda", icon: House },
  { id: "about", label: "Tentang Kami", icon: FileText },
  { id: "works", label: "Galeri & Karya", icon: Images },
  { id: "achievements", label: "Prestasi", icon: Trophy },
  { id: "contact", label: "Kontak & Sosial", icon: UsersRound },
  { id: "media", label: "Pustaka Media", icon: Folder },
  { id: "backup", label: "Cadangkan & pulihkan", icon: CloudDownload },
] as const;
const blankWork: Work = {
  id: "",
  slug: "",
  kind: "stage",
  title: "",
  excerpt: "",
  body: "",
  author: "",
  date: "",
  location: "",
  medium: "",
  cover: "",
  images: [],
  attachment: "",
  streamUrl: "",
  status: "draft",
  featured: false,
  isExample: false,
  sortOrder: 0,
  version: 0,
  updatedAt: "",
};
const blankAward: Achievement = {
  id: "",
  title: "",
  organizer: "",
  year: "",
  level: "",
  description: "",
  image: "",
  status: "draft",
  isExample: false,
  sortOrder: 0,
  version: 0,
  updatedAt: "",
};
const FieldErrorsContext = createContext<FieldErrors>({});
function useFieldFeedback(name: string) {
  const errors = useContext(FieldErrorsContext)[name] ?? [];
  const id = useId();
  return {
    errors,
    id,
    props: {
      name,
      "aria-invalid": errors.length > 0 || undefined,
      "aria-describedby": errors.length ? id + "-error" : undefined,
    },
  };
}
function FieldError({ id, errors }: { id: string; errors: string[] }) {
  return errors.length ? (
    <small className="field-error" id={id + "-error"}>
      {errors.join(" ")}
    </small>
  ) : null;
}
function Field({
  name,
  label,
  value,
  onChange,
  multiline = false,
  rows = 5,
  type = "text",
  help,
  required = false,
  min,
  max,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  rows?: number;
  type?: string;
  help?: string;
  required?: boolean;
  min?: number;
  max?: number;
}) {
  const feedback = useFieldFeedback(name);
  const inputProps = {
    ...feedback.props,
    "aria-describedby":
      [help ? feedback.id + "-help" : "", feedback.props["aria-describedby"]]
        .filter(Boolean)
        .join(" ") || undefined,
  };
  return (
    <label className="cms-field">
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      {multiline ? (
        <textarea
          {...inputProps}
          value={value}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          required={required}
        />
      ) : (
        <input
          {...inputProps}
          type={type}
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
        />
      )}{" "}
      {help && <small id={feedback.id + "-help"}>{help}</small>}
      <FieldError id={feedback.id} errors={feedback.errors} />
    </label>
  );
}
function ChoiceField({
  name,
  label,
  value,
  onChange,
  options,
  disabled = false,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  const feedback = useFieldFeedback(name);
  return (
    <div className="cms-field">
      <label htmlFor={feedback.id}>{label}</label>
      <CMSSelect
        id={feedback.id}
        name={name}
        label={label}
        value={value}
        onChange={onChange}
        options={options}
        disabled={disabled}
        invalid={!!feedback.errors.length}
        describedBy={feedback.props["aria-describedby"]}
      />
      <FieldError id={feedback.id} errors={feedback.errors} />
    </div>
  );
}
function EntryThumbnail({ entry }: { entry: Entry }) {
  const src = "kind" in entry ? coverSource(entry) : entry.image;
  return src ? (
    <img
      className="cms-row-thumbnail"
      src={src}
      alt=""
      loading="lazy"
      width={68}
      height={68}
    />
  ) : (
    <span className="cms-row-thumbnail cms-row-placeholder">
      <ImageIcon aria-hidden="true" />
    </span>
  );
}
function MediaField({
  name,
  label,
  value,
  onChange,
  media,
  onUpload,
  pdf = false,
  previewValue = "",
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  media: MediaItem[];
  onUpload: (f: File) => Promise<string>;
  pdf?: boolean;
  previewValue?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const preview = value || previewValue;
  const feedback = useFieldFeedback(name);
  return (
    <div className="cms-field media-field">
      <span>{label}</span>
      <div className="media-input">
        <input
          {...feedback.props}
          disabled={uploading}
          aria-label={label + " URL"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={pdf ? "URL lampiran PDF" : "URL gambar atau pilih file"}
        />
        {value && (
          <button
            type="button"
            disabled={uploading}
            className="icon-button"
            aria-label={"Kosongkan " + label}
            onClick={() => onChange("")}
          >
            <X />
          </button>
        )}
      </div>
      <div className="media-picker">
        {preview && !pdf && (
          <img
            className="field-preview"
            src={preview}
            alt={"Preview " + label}
          />
        )}
        <div className="media-actions">
          <label className="upload-control">
            {uploading ? <Loader2 /> : <Upload />}
            {uploading ? "Mengunggah…" : "Unggah " + (pdf ? "PDF" : "gambar")}
            <input
              type="file"
              disabled={uploading}
              accept={
                pdf ? "application/pdf" : "image/jpeg,image/png,image/webp"
              }
              onChange={async (e) => {
                const input = e.currentTarget;
                const f = input.files?.[0];
                if (!f) return;
                setUploading(true);
                setError("");
                try {
                  onChange(await onUpload(f));
                } catch (err) {
                  setError((err as Error).message);
                } finally {
                  setUploading(false);
                  input.value = "";
                }
              }}
            />
          </label>
          <MediaPicker
            media={media}
            pdf={pdf}
            disabled={uploading}
            label={label}
            onChoose={onChange}
          />
        </div>
      </div>
      <small>
        {pdf ? "PDF" : "JPG, PNG, atau WebP"} · maksimal 10 MB per file.
      </small>
      <FieldError id={feedback.id} errors={feedback.errors} />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function AdminCMS(props: Props) {
  async function api(path: string, method = "GET", body?: unknown) {
    const response = await fetch("/api/admin/" + path, {
      method,
      headers: {
        ...(body && !(body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...(method !== "GET" ? { "X-CMS-Generation": props.generation } : {}),
      },
      body:
        body instanceof FormData
          ? body
          : body
            ? JSON.stringify(body)
            : undefined,
    });
    const data = (await response.json()) as Record<string, unknown>;
    if (!response.ok)
      throw new AdminRequestError(
        response.status === 401
          ? "Sesi berakhir. Salin isian atau masuk kembali melalui tab baru, lalu coba simpan lagi."
          : String(data.error || "Permintaan gagal."),
        response.status,
        data.code as AdminErrorCode | undefined,
        (data.fieldErrors as FieldErrors | undefined) ?? {},
      );
    return data;
  }

  const [section, setSection] = useState<Section>(
    nav.some((n) => n.id === props.initialSection)
      ? (props.initialSection as Section)
      : "hero",
  );
  const [settings, setSettings] = useState(props.settings.data);
  const [version, setVersion] = useState(props.settings.version);
  const [savedSettings, setSavedSettings] = useState(
    JSON.stringify(props.settings.data),
  );
  const [works, setWorks] = useState(props.works);
  const [awards, setAwards] = useState(props.achievements);
  const [media, setMedia] = useState(props.media);
  const [edit, setEdit] = useState<Entry | null>(null);
  const [savedEdit, setSavedEdit] = useState("");
  const [autoSlug, setAutoSlug] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [albumUrl, setAlbumUrl] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<AdminRequestError | null>(null);
  const [copyText, setCopyText] = useState("");
  const [uploads, setUploads] = useState(0);
  const pendingUploads = useRef(0);
  const errorBox = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);
  const [drawer, setDrawer] = useState(false);
  const [destination, setDestination] = useState<Section | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const switching = useRef(false);
  const drawerScroll = useRef(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let baseline = viewport.height;
    let viewportWidth = viewport.width;
    const update = () => {
      if (Math.abs(viewportWidth - viewport.width) > 40) {
        baseline = viewport.height;
        viewportWidth = viewport.width;
      } else baseline = Math.max(baseline, viewport.height);
      setKeyboard(
        baseline - viewport.height > 150 &&
          !!document.activeElement?.matches(
            'input,textarea,[contenteditable="true"]',
          ),
      );
    };
    viewport.addEventListener("resize", update);
    document.addEventListener("focusout", update);
    return () => {
      viewport.removeEventListener("resize", update);
      document.removeEventListener("focusout", update);
    };
  }, []);
  const settingsDirty = JSON.stringify(settings) !== savedSettings;
  const editDirty =
    !!edit && (JSON.stringify(edit) !== savedEdit || !!albumUrl);
  const dirty = settingsDirty || editDirty || uploads > 0;
  const locked = busy || uploads > 0;
  useEffect(() => {
    if (!dirty) return;
    const fn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, [dirty]);
  function clearField(key: string) {
    setNotice("");
    setFieldErrors((errors) => {
      if (!(key in errors)) return errors;
      const next = { ...errors };
      delete next[key];
      return next;
    });
  }
  const change = (key: keyof Settings, v: string) => {
    clearField(key);
    setSettings((s) => ({ ...s, [key]: v }));
  };
  const changeEntry = (key: string, value: unknown) => {
    clearField(key);
    if (key === "kind" && !["stage", "art"].includes(String(value))) {
      setAlbumUrl("");
      clearField("albumUrl");
    }
    setEdit((e) => (e ? { ...e, [key]: value } : e));
  };
  const clearMessages = () => {
    setError("");
    setNotice("");
    setFieldErrors({});
    setFailure(null);
    setCopyText("");
  };
  function focusError() {
    requestAnimationFrame(() => {
      (
        main.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
        errorBox.current
      )?.focus();
    });
  }
  function handleFailure(cause: unknown, profile = false) {
    const err =
      cause instanceof Error
        ? cause
        : new Error("Permintaan gagal. Coba lagi.");
    setError(err.message);
    if (err instanceof AdminRequestError) {
      setFailure(err);
      setFieldErrors(err.fieldErrors);
      if (profile) {
        const first = Object.keys(err.fieldErrors)[0];
        if (["aboutTitle", "aboutText"].includes(first)) setSection("about");
        else if (
          [
            "contactTitle",
            "contactIntro",
            "contactName",
            "whatsapp",
            "email",
            "address",
            "mapUrl",
            "instagram",
            "youtube",
            "spotify",
            "tiktok",
          ].includes(first)
        )
          setSection("contact");
        else if (first && first !== "_form" && first !== "version")
          setSection("hero");
      }
    }
    focusError();
  }
  function focusSection() {
    // A late dialog cleanup must never steal focus from someone already typing.
    const active=document.activeElement;
    if(active&&main.current?.contains(active)&&active.matches('input,textarea,select,[role="combobox"],[contenteditable="true"]'))return;
    heading.current?.focus({preventScroll:true});heading.current?.scrollIntoView({block:'start',behavior:'instant'});
  }
  function switchSection(next: Section) {
    switching.current = true;
    setDrawer(false);
    setDestination(null);
    setSection(next);
    setEdit(null);
    setAlbumUrl("");
    setQuery("");
    clearMessages();
    const url = new URL(window.location.href);
    url.searchParams.set("bagian", next);
    window.history.replaceState(null, "", url);
    requestAnimationFrame(focusSection);
  }
  const navigate = (next: Section) => {
    if (locked) return;
    if (next === section) {
      setDrawer(false);
      return;
    }
    if (settingsDirty || editDirty) {
      setDrawer(false);
      setDestination(next);
      return;
    }
    switchSection(next);
  };
  async function continueNavigation(save: boolean) {
    if (!destination || locked) return;
    const next = destination;
    if (save) {
      const form =
        main.current?.querySelector<HTMLFormElement>("form.edit-box");
      if (form && !form.reportValidity()) {
        setDestination(null);
        return;
      }
      if (settingsDirty && !(await saveSettings())) return;
      if (editDirty && !(await saveEntry())) return;
    } else {
      setSettings(JSON.parse(savedSettings));
    }
    switchSection(next);
  }

  const begin = (entry: Entry) => {
    if (locked) return;
    setEdit({ ...entry });
    setSavedEdit(JSON.stringify(entry));
    setAutoSlug(!entry.id);
    setAlbumUrl("");
    clearMessages();
    requestAnimationFrame(focusSection);
  };
  async function upload(file: File) {
    if (file.size > MAX_UPLOAD_BYTES)
      throw new Error("Ukuran file maksimal 10 MB.");
    pendingUploads.current++;
    setUploads(pendingUploads.current);
    setNotice("");
    try {
      const form = new FormData();
      form.set("file", file);
      const item = (await api("media", "POST", form)) as unknown as MediaItem;
      setMedia((items) => [item, ...items]);
      return item.url;
    } catch (err) {
      if (err instanceof AdminRequestError && err.status === 401)
        handleFailure(err);
      throw err;
    } finally {
      pendingUploads.current--;
      setUploads(pendingUploads.current);
    }
  }
  async function saveSettings(e?: FormEvent) {
    e?.preventDefault();
    if (busy || pendingUploads.current) return false;
    setBusy(true);
    clearMessages();
    try {
      const result = (await api("settings", "PUT", {
        data: settings,
        version,
      })) as unknown as SettingsDoc;
      setSettings(result.data);
      setSavedSettings(JSON.stringify(result.data));
      setVersion(result.version);
      setNotice("Perubahan tersimpan dan sudah tampil di website.");
      return true;
    } catch (e) {
      setDestination(null);
      handleFailure(e, true);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function saveEntry(e?: FormEvent) {
    e?.preventDefault();
    if (!edit || busy || pendingUploads.current) return false;
    if (albumUrl) {
      clearMessages();
      setError(
        "Foto album belum ditambahkan. Tekan Tambahkan foto atau kosongkan pilihan foto.",
      );
      setFieldErrors({ albumUrl: ["Tekan Tambahkan foto sebelum menyimpan."] });
      setDestination(null);
      focusError();
      return false;
    }
    setBusy(true);
    clearMessages();
    const collection = section === "works" ? "works" : "achievements";
    const { id, version, updatedAt, ...data } = edit;
    try {
      const result = (await api(
        collection + (id ? "/" + id : ""),
        id ? "PUT" : "POST",
        { data, ...(id ? { version } : {}) },
      )) as unknown as Entry;
      if (collection === "works")
        setWorks((items) => [
          result as Work,
          ...items.filter((w) => w.id !== result.id),
        ]);
      else
        setAwards((items) => [
          result as Achievement,
          ...items.filter((a) => a.id !== result.id),
        ]);
      setEdit(result);
      setSavedEdit(JSON.stringify(result));
      setAutoSlug(false);
      setNotice(
        result.status === "published"
          ? "Konten tersimpan dan diterbitkan."
          : "Draf tersimpan. Konten belum tampil di website.",
      );
      return true;
    } catch (e) {
      setDestination(null);
      handleFailure(e);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function deleteEntry(entry: Entry) {
    if (locked) return;
    if (
      !window.confirm(
        `Hapus “${entry.title}”? Konten akan dihapus dari website.`,
      )
    )
      return;
    setBusy(true);
    clearMessages();
    try {
      await api(`${section}/${entry.id}?version=${entry.version}`, "DELETE");
      if (section === "works")
        setWorks((items) => items.filter((w) => w.id !== entry.id));
      else setAwards((items) => items.filter((a) => a.id !== entry.id));
      setEdit(null);
      setNotice("Konten dihapus. File media tetap ada di pustaka.");
    } catch (e) {
      handleFailure(e);
    } finally {
      setBusy(false);
    }
  }
  async function deleteMedia(item: MediaItem) {
    if (locked) return;
    if (!window.confirm(`Hapus file “${item.name}” secara permanen?`)) return;
    setBusy(true);
    clearMessages();
    try {
      await api("media/" + item.id, "DELETE");
      setMedia((items) => items.filter((m) => m.id !== item.id));
      setNotice("File dihapus.");
    } catch (e) {
      handleFailure(e);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    if (locked) return;
    if (
      dirty &&
      !window.confirm("Perubahan belum disimpan. Keluar dari admin?")
    )
      return;
    setBusy(true);
    clearMessages();
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Belum berhasil keluar. Coba kembali.");
      window.location.assign("/admin/login");
    } catch (e) {
      handleFailure(e);
      setBusy(false);
    }
  }
  async function copyFields() {
    const text = JSON.stringify(
      {
        profil: settings,
        ...(edit ? { konten: edit, fotoBelumDitambahkan: albumUrl } : {}),
      },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Isian disalin. Simpan salinan sebelum memuat ulang.");
    } catch {
      setCopyText(text);
      setNotice("Pilih dan salin isian pada kotak salinan.");
    }
  }
  function reload() {
    if (
      dirty &&
      !window.confirm(
        "Perubahan belum disimpan akan hilang. Pastikan isian sudah disalin. Muat ulang?",
      )
    )
      return;
    window.location.reload();
  }
  const field = (
    label: string,
    key: keyof Settings,
    options: Partial<Parameters<typeof Field>[0]> = {},
  ) => (
    <Field
      name={key}
      label={label}
      value={settings[key]}
      onChange={(v) => change(key, v)}
      {...options}
    />
  );
  const w = edit && "kind" in edit ? edit : null;
  const a = edit && !("kind" in edit) ? edit : null;
  const rows = (section === "works" ? works : awards)
    .filter((e) =>
      e.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <FieldErrorsContext.Provider value={fieldErrors}>
      <main
        ref={main}
        className={"admin" + (keyboard ? " cms-keyboard-open" : "")}
        id="main-content"
      >
        <header className="admin-top">
          <div className="cms-mobile-bar">
            <button
              ref={menuButton}
              className="icon-button"
              type="button"
              aria-label="Buka menu admin"
              aria-haspopup="dialog"
              aria-expanded={drawer}
              onClick={() => {
                switching.current = false;
                drawerScroll.current = window.scrollY;
                setDrawer(true);
              }}
            >
              <Menu />
            </button>
            <div className="cms-mobile-brand">
              <img src="/images/logo.png" alt="Logo Teater Gabung" width={32} height={32} />
              <span>
                <strong>Teater Gabung</strong>
                <small>{nav.find((n) => n.id === section)?.label}</small>
              </span>
            </div>
            <a
              className="icon-button"
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Lihat website"
            >
              <ArrowUpRight />
            </a>
          </div>
          <a
            href="/admin"
            className="admin-brand"
            onClick={(e) => {
              if (locked) e.preventDefault();
            }}
          >
            <img src="/images/logo.png" alt="" width={47} height={47} />
            <strong>
              TEATER GABUNG <span>/ STUDIO KONTEN</span>
            </strong>
          </a>
          <div className="admin-user">
            <span>{props.user.name}</span>
            <button className="text-link" disabled={locked} onClick={logout}>
              Keluar
            </button>
            <a href="/" target="_blank" rel="noopener noreferrer">
              Lihat website
              <ArrowUpRight />
            </a>
          </div>
        </header>
        <div className="admin-body">
          <aside className="admin-side" aria-label="Menu admin">
            {nav.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                disabled={locked}
                className={section === id ? "active" : ""}
                onClick={() => navigate(id)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </aside>
          <div className="admin-main">
            <div className="cms-heading">
              <div>
                <div className="eyebrow">Kelola website</div>
                <h1 ref={heading} tabIndex={-1}>
                  {edit
                    ? (edit.id ? "Edit " : "Tambah ") +
                      (w ? "karya" : "prestasi")
                    : nav.find((n) => n.id === section)?.label}
                </h1>
              </div>
              <div className="cms-dirty-status" role="status">
                {settingsDirty && (
                  <span className="status">Profil belum disimpan</span>
                )}
                {editDirty && (
                  <span className="status">Perubahan belum disimpan</span>
                )}
                {uploads > 0 && (
                  <span className="status">Menunggu unggahan…</span>
                )}
              </div>
            </div>
            {notice && (
              <p className="form-success" role="status">
                <Check />
                {notice}
              </p>
            )}
            {error && (
              <div
                ref={errorBox}
                tabIndex={-1}
                className="form-error cms-error"
                role="alert"
              >
                <p>{error}</p>
                {(failure?.status === 401 ||
                  failure?.code === "VERSION_CONFLICT" ||
                  failure?.code === "CMS_RELOAD_REQUIRED") && (
                  <div className="cms-recovery">
                    <button
                      type="button"
                      className="text-link"
                      onClick={copyFields}
                    >
                      Salin isian
                    </button>
                    {failure.status === 401 ? (
                      <a
                        className="text-link"
                        href="/admin/login"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Masuk di tab baru
                        <ArrowUpRight />
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="text-link"
                        onClick={reload}
                      >
                        Muat ulang setelah menyalin
                      </button>
                    )}
                  </div>
                )}
                {copyText && (
                  <label className="cms-field">
                    <span>Salinan isian</span>
                    <textarea
                      readOnly
                      value={copyText}
                      rows={8}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                  </label>
                )}
              </div>
            )}
            {["hero", "about", "contact"].includes(section) && (
              <form
                id="cms-profile-form"
                onSubmit={saveSettings}
                className="edit-box"
              >
                <fieldset className="cms-fields" disabled={busy}>
                  {section === "hero" && (
                    <>
                      <h2>Tampilan pembuka</h2>
                      <p className="form-intro">
                        Teks dan foto yang pertama kali dilihat pengunjung.
                      </p>
                      <div className="form-grid">
                        {field("Nama UKM", "name", { required: true })}
                        {field("Tagline", "tagline")}
                        {field("Universitas", "university")}
                        {field("Label pembuka", "heroLabel")}
                      </div>
                      {field("Judul utama", "heroTitle", { required: true })}
                      {field("Deskripsi singkat", "heroDescription", {
                        multiline: true,
                        rows: 3,
                      })}
                      <MediaField
                        name="heroImage"
                        label="Foto pembuka"
                        value={settings.heroImage}
                        onChange={(v) => change("heroImage", v)}
                        media={media}
                        onUpload={upload}
                      />
                      {field(
                        "Deskripsi foto untuk aksesibilitas",
                        "heroImageAlt",
                      )}
                      <div className="form-grid">
                        {field("Kredit / keterangan foto", "heroImageCredit")}
                        {field("Tautan sumber foto", "heroImageCreditUrl", {
                          type: "url",
                        })}
                      </div>
                    </>
                  )}
                  {section === "about" && (
                    <>
                      <h2>Profil & sejarah singkat</h2>
                      <p className="form-intro">
                        Profil dan sejarah tampil dalam satu bagian.
                      </p>
                      {field("Judul bagian", "aboutTitle", { required: true })}
                      {field("Isi profil dan sejarah", "aboutText", {
                        multiline: true,
                        rows: 12,
                        required: true,
                        help: "Pisahkan paragraf dengan satu baris kosong.",
                      })}
                    </>
                  )}
                  {section === "contact" && (
                    <>
                      <h2>Kontak & media sosial</h2>
                      <p className="form-intro">
                        Kolom yang dikosongkan tidak akan menjadi tautan pada
                        website.
                      </p>
                      {field("Judul bagian kontak", "contactTitle")}
                      {field("Pengantar kontak", "contactIntro", {
                        multiline: true,
                        rows: 2,
                      })}
                      <div className="form-grid">
                        {field("Nama narahubung", "contactName")}
                        {field("WhatsApp", "whatsapp", {
                          help: "Contoh format: 62812… atau 0812…",
                          type: "tel",
                        })}
                        {field("Email", "email", { type: "email" })}
                        {field("Tautan peta", "mapUrl", { type: "url" })}
                      </div>
                      {field("Alamat", "address", { multiline: true, rows: 3 })}
                      <div className="form-grid">
                        {field("Instagram", "instagram", { type: "url" })}
                        {field("YouTube", "youtube", { type: "url" })}
                        {field("Spotify", "spotify", { type: "url" })}
                        {field("TikTok", "tiktok", { type: "url" })}
                      </div>
                    </>
                  )}
                  <div className="form-actions cms-save-actions">
                    <button className="action" disabled={locked} type="submit">
                      {busy ? <Loader2 /> : <Save />}
                      {busy ? "Menyimpan…" : "Simpan perubahan"}
                    </button>
                    <a
                      className="text-link"
                      href="/"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Lihat website
                      <ArrowUpRight />
                    </a>
                  </div>
                </fieldset>
              </form>
            )}
            {["works", "achievements"].includes(section) && !edit && (
              <>
                <div className="cms-toolbar">
                  <label className="search-field">
                    <Search />
                    <input
                      aria-label="Cari konten"
                      placeholder="Cari judul…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  <button
                    className="action"
                    disabled={locked}
                    onClick={() =>
                      begin(
                        section === "works"
                          ? { ...blankWork }
                          : { ...blankAward },
                      )
                    }
                  >
                    <Plus />
                    Tambah {section === "works" ? "karya" : "prestasi"}
                  </button>
                </div>
                <div className="cms-list">
                  <div className="cms-list-head" aria-hidden="true">
                    <span>{section === "works" ? "Karya" : "Prestasi"}</span>
                    <span>{section === "works" ? "Jenis karya" : "Tahun"}</span>
                    <span>Status</span>
                    <span>Aksi</span>
                  </div>
                  {rows.map((row) => (
                    <article className="cms-list-row" key={row.id}>
                      <div className="cms-row-copy">
                        <EntryThumbnail entry={row} />
                        <div className="cms-row-text">
                          <h2>{row.title}</h2>
                          <p>
                            {"kind" in row
                              ? kindLabels[row.kind]
                              : row.year || "Tahun belum diisi"}
                            {row.isExample ? " · Contoh konten" : ""}
                          </p>
                        </div>
                      </div>
                      <span className="cms-row-type">
                        {"kind" in row ? kindLabels[row.kind] : row.year || "—"}
                      </span>
                      <span
                        className={
                          "status " +
                          (row.status === "published" ? "published" : "")
                        }
                      >
                        {row.status === "published" ? "Terbit" : "Draf"}
                      </span>
                      <button
                        className="icon-button"
                        aria-label={"Edit " + row.title}
                        disabled={locked}
                        onClick={() => begin(row)}
                      >
                        <Pencil />
                      </button>
                      <button
                        className="icon-button danger"
                        aria-label={"Hapus " + row.title}
                        disabled={locked}
                        onClick={() => deleteEntry(row)}
                      >
                        <Trash2 />
                      </button>
                    </article>
                  ))}
                  {!rows.length && (
                    <p className="empty-state">
                      {query
                        ? "Tidak ada judul yang cocok. Coba kata lain."
                        : "Belum ada konten. Tambahkan yang pertama."}
                    </p>
                  )}
                </div>
              </>
            )}
            {edit && (
              <form
                id="cms-entry-form"
                className="edit-box"
                onSubmit={saveEntry}
              >
                <fieldset className="cms-fields" disabled={busy}>
                  <button
                    className="text-link back-button"
                    disabled={locked}
                    type="button"
                    onClick={() => {
                      if (
                        !editDirty ||
                        window.confirm(
                          "Perubahan belum disimpan. Kembali ke daftar?",
                        )
                      ) {
                        setEdit(null);
                        clearMessages();
                      }
                    }}
                  >
                    <ArrowLeft />
                    Kembali ke daftar
                  </button>
                  <Field
                    name="title"
                    label="Judul"
                    required
                    value={edit.title}
                    onChange={(title) => {
                      clearField("title");
                      if (autoSlug) clearField("slug");
                      setEdit((e) =>
                        e
                          ? {
                              ...e,
                              title,
                              ...(autoSlug && "slug" in e
                                ? { slug: slugify(title) }
                                : {}),
                            }
                          : e,
                      );
                    }}
                  />
                  {w && (
                    <>
                      <div className="form-grid">
                        <ChoiceField
                          name="kind"
                          disabled={uploads > 0}
                          label="Jenis karya"
                          value={w.kind}
                          onChange={(v) => changeEntry("kind", v)}
                          options={Object.entries(kindLabels).map(
                            ([value, label]) => ({ value, label }),
                          )}
                        />
                        <Field
                          name="slug"
                          label="Slug URL"
                          required
                          value={w.slug}
                          onChange={(v) => {
                            setAutoSlug(false);
                            changeEntry("slug", v);
                          }}
                          help="Huruf kecil, angka, dan tanda hubung."
                        />
                        <Field
                          name="author"
                          label="Nama penulis / seniman"
                          value={w.author}
                          onChange={(v) => changeEntry("author", v)}
                        />
                        <Field
                          name="date"
                          label="Tanggal"
                          value={w.date}
                          onChange={(v) => changeEntry("date", v)}
                          type="date"
                        />
                      </div>
                      <Field
                        name="excerpt"
                        label="Ringkasan"
                        value={w.excerpt}
                        onChange={(v) => changeEntry("excerpt", v)}
                        multiline
                        rows={2}
                      />
                      <MediaField
                        name="cover"
                        label="Sampul karya"
                        previewValue={coverSource(w)}
                        value={w.cover}
                        onChange={(v) => changeEntry("cover", v)}
                        media={media}
                        onUpload={upload}
                      />
                      {w.kind === "stage" && (
                        <Field
                          name="location"
                          label="Lokasi pementasan"
                          value={w.location}
                          onChange={(v) => changeEntry("location", v)}
                        />
                      )}{" "}
                      {w.kind === "art" && (
                        <Field
                          name="medium"
                          label="Media / ukuran lukisan"
                          value={w.medium}
                          onChange={(v) => changeEntry("medium", v)}
                        />
                      )}
                      {["stage", "art"].includes(w.kind) && (
                        <div className="album-editor">
                          <h3>Foto album</h3>
                          <p className="form-intro">
                            Tambahkan sampai 50 foto. Urutan di bawah mengikuti
                            urutan tampil.
                          </p>
                          <div className="album-admin-grid">
                            {w.images.map((url, i) => (
                              <div key={i}>
                                <img src={url} alt={"Foto " + (i + 1)} />
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label={
                                    "Hapus foto " + (i + 1) + " dari album"
                                  }
                                  onClick={() =>
                                    changeEntry(
                                      "images",
                                      w.images.filter((_, n) => n !== i),
                                    )
                                  }
                                >
                                  <X />
                                </button>
                              </div>
                            ))}
                          </div>
                          <MediaField
                            name="albumUrl"
                            label="Tambah foto ke album"
                            value={albumUrl}
                            onChange={(v) => {
                              clearField("albumUrl");
                              setAlbumUrl(v);
                            }}
                            media={media}
                            onUpload={upload}
                          />
                          <button
                            className="action outline"
                            type="button"
                            disabled={
                              uploads > 0 || !albumUrl || w.images.length >= 50
                            }
                            onClick={() => {
                              if (!safeUrl(albumUrl, true)) {
                                setError("URL foto tidak valid.");
                                return;
                              }
                              clearField("albumUrl");
                              changeEntry("images", [...w.images, albumUrl]);
                              setAlbumUrl("");
                            }}
                          >
                            <Plus />
                            Tambahkan foto
                          </button>
                        </div>
                      )}
                      {w.kind === "music" && (
                        <Field
                          name="streamUrl"
                          label="Tautan YouTube / Spotify"
                          value={w.streamUrl}
                          onChange={(v) => changeEntry("streamUrl", v)}
                          type="url"
                          help="Tautan video YouTube atau track, album, playlist, episode, atau show Spotify."
                        />
                      )}
                      <Field
                        name="body"
                        label={
                          ["poem", "story", "script"].includes(w.kind)
                            ? "Isi karya"
                            : "Deskripsi karya"
                        }
                        value={w.body}
                        onChange={(v) => changeEntry("body", v)}
                        multiline
                        rows={12}
                        help="Teks biasa. Baris dan paragraf dipertahankan; HTML tidak dijalankan."
                      />
                      {["poem", "story", "script"].includes(w.kind) && (
                        <MediaField
                          name="attachment"
                          label="Lampiran naskah (opsional)"
                          value={w.attachment}
                          onChange={(v) => changeEntry("attachment", v)}
                          media={media}
                          onUpload={upload}
                          pdf
                        />
                      )}
                      <label className="checkbox-field">
                        <input
                          type="checkbox"
                          checked={w.featured}
                          onChange={(e) =>
                            changeEntry("featured", e.target.checked)
                          }
                        />
                        Tampilkan sebagai karya pilihan di beranda
                      </label>
                    </>
                  )}
                  {a && (
                    <>
                      <div className="form-grid">
                        <Field
                          name="organizer"
                          label="Penyelenggara / festival"
                          value={a.organizer}
                          onChange={(v) => changeEntry("organizer", v)}
                        />
                        <Field
                          name="year"
                          label="Tahun"
                          value={a.year}
                          onChange={(v) => changeEntry("year", v)}
                        />
                        <Field
                          name="level"
                          label="Tingkat / kategori"
                          value={a.level}
                          onChange={(v) => changeEntry("level", v)}
                        />
                      </div>
                      <Field
                        name="description"
                        label="Deskripsi prestasi"
                        value={a.description}
                        onChange={(v) => changeEntry("description", v)}
                        multiline
                        rows={6}
                      />
                      <MediaField
                        name="image"
                        label="Dokumentasi prestasi"
                        value={a.image}
                        onChange={(v) => changeEntry("image", v)}
                        media={media}
                        onUpload={upload}
                      />
                    </>
                  )}
                  <div className="form-grid">
                    <ChoiceField
                      name="status"
                      label="Status"
                      value={edit.status}
                      onChange={(v) => changeEntry("status", v)}
                      options={[
                        { value: "draft", label: "Draf — belum tampil publik" },
                        {
                          value: "published",
                          label: "Terbit — tampil di website",
                        },
                      ]}
                    />
                    <Field
                      name="sortOrder"
                      label="Urutan tampil"
                      type="number"
                      min={0}
                      max={9999}
                      value={String(edit.sortOrder)}
                      onChange={(v) => changeEntry("sortOrder", Number(v))}
                      help="Angka 0–9999. Angka lebih kecil tampil lebih dahulu."
                    />
                  </div>
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={edit.isExample}
                      onChange={(e) =>
                        changeEntry("isExample", e.target.checked)
                      }
                    />
                    Tandai sebagai contoh konten
                  </label>
                  <div className="form-actions cms-save-actions">
                    <button className="action" type="submit" disabled={locked}>
                      {busy ? <Loader2 /> : <Save />}
                      {busy
                        ? "Menyimpan…"
                        : "Simpan " +
                          (edit.status === "draft" ? "draf" : "& terbitkan")}
                    </button>
                    {w?.id && (
                      <a
                        className="action outline"
                        href={"/admin/preview/" + w.id}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Pratinjau tersimpan
                        <ArrowUpRight />
                      </a>
                    )}
                    {edit.id && (
                      <button
                        type="button"
                        className="text-link danger"
                        disabled={locked}
                        onClick={() => deleteEntry(edit)}
                      >
                        <Trash2 />
                        Hapus
                      </button>
                    )}
                  </div>
                </fieldset>
              </form>
            )}
            {section === "media" && (
              <>
                <p className="form-intro">
                  JPG, PNG, WebP, dan PDF · maksimal 10 MB per file. File yang
                  masih digunakan pada konten tidak dapat dihapus.
                </p>
                <label className="upload-control media-upload">
                  <Upload />
                  {busy ? "Mengunggah…" : "Unggah file"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    disabled={locked}
                    onChange={async (e) => {
                      const input = e.currentTarget;
                      const file = input.files?.[0];
                      if (!file) return;
                      setBusy(true);
                      clearMessages();
                      try {
                        await upload(file);
                        setNotice("File berhasil diunggah.");
                      } catch (e) {
                        handleFailure(e);
                      } finally {
                        setBusy(false);
                        input.value = "";
                      }
                    }}
                  />
                </label>
                <div className="media-library">
                  {media.map((m) => (
                    <article key={m.id} className="media-item">
                      <a
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={"Buka " + m.name}
                      >
                        {m.mime.startsWith("image/") ? (
                          <img src={m.url} alt={m.name} loading="lazy" />
                        ) : (
                          <div className="pdf-cover">
                            <FileText />
                          </div>
                        )}
                      </a>
                      <div>
                        <h2>{m.name}</h2>
                        <p>{(m.size / 1024).toFixed(0)} KB</p>
                        <div className="media-item-actions">
                          <a
                            href={m.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Buka
                            <ArrowUpRight />
                          </a>
                          <button
                            className="icon-button danger"
                            aria-label={"Hapus " + m.name}
                            onClick={() => deleteMedia(m)}
                            disabled={locked}
                          >
                            <Trash2 />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                {!media.length && (
                  <p className="empty-state">
                    Pustaka masih kosong. Unggah dokumentasi pertama.
                  </p>
                )}
              </>
            )}
            {section === "backup" && (
              <WebsiteTransfer generation={props.generation} />
            )}
          </div>
        </div>
        <CMSDialog
          open={drawer}
          onOpenChange={setDrawer}
          title="Menu admin"
          description="Pilih bagian website yang ingin dikelola."
          drawer
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            requestAnimationFrame(() => {
              if (switching.current) {
                focusSection();
              } else {
                menuButton.current?.focus({ preventScroll: true });
                window.scrollTo({
                  top: drawerScroll.current,
                  behavior: "instant",
                });
              }
            });
          }}
        >
          <nav className="cms-drawer-nav" aria-label="Navigasi admin mobile">
            {nav.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                disabled={locked}
                aria-current={section === id ? "page" : undefined}
                onClick={() => navigate(id)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <div className="cms-drawer-account">
            <span>{props.user.name}</span>
            <button
              type="button"
              className="text-link"
              disabled={locked}
              onClick={logout}
            >
              Keluar
            </button>
          </div>
        </CMSDialog>
        <CMSDialog
          open={destination !== null}
          onOpenChange={(open) => {
            if (!open && !busy) setDestination(null);
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            requestAnimationFrame(() => {
              (
                main.current?.querySelector<HTMLElement>(
                  '[aria-invalid="true"]',
                ) ?? heading.current
              )?.focus({ preventScroll: true });
            });
          }}
          title="Simpan perubahan?"
          description="Ada isian yang belum disimpan. Tentukan sebelum berpindah bagian."
        >
          <div className="cms-dialog-actions">
            <button
              type="button"
              className="action"
              disabled={locked}
              onClick={() => continueNavigation(true)}
            >
              Simpan & lanjutkan
            </button>
            <button
              type="button"
              className="action outline"
              disabled={locked}
              onClick={() => continueNavigation(false)}
            >
              Buang perubahan
            </button>
            <button
              type="button"
              className="text-link"
              disabled={busy}
              onClick={() => setDestination(null)}
            >
              Tetap di sini
            </button>
          </div>
        </CMSDialog>
      </main>
    </FieldErrorsContext.Provider>
  );
}
