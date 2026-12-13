"use client";
import { useRef, useState, type ReactNode } from "react";
import { Dialog, Select } from "radix-ui";
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Search,
  X,
} from "lucide-react";
import type { MediaItem } from "@/lib/types";
export function CMSSelect({
  id,
  name,
  label,
  value,
  onChange,
  options,
  disabled,
  invalid,
  describedBy,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <Select.Root
      name={name}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
    >
      <Select.Trigger
        id={id}
        className="cms-select-trigger"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      >
        <Select.Value />
        <Select.Icon>
          <ChevronDown />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="cms-select-content"
          position="popper"
          sideOffset={6}
          collisionPadding={12}
        >
          <Select.ScrollUpButton className="cms-select-scroll">
            <ChevronUp />
          </Select.ScrollUpButton>
          <Select.Viewport>
            {options.map((o) => (
              <Select.Item
                className="cms-select-item"
                key={o.value}
                value={o.value}
              >
                <Select.ItemText>{o.label}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="cms-select-scroll">
            <ChevronDown />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
export function CMSDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  drawer = false,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  drawer?: boolean;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const returnTarget = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="cms-overlay" />
        <Dialog.Content
          className={"cms-dialog" + (drawer ? " cms-drawer" : "")}
          onOpenAutoFocus={() => {
            returnTarget.current = document.activeElement as HTMLElement;
          }}
          onCloseAutoFocus={(event) => {
            if (onCloseAutoFocus) {
              onCloseAutoFocus(event);
              return;
            }
            event.preventDefault();
            const target = returnTarget.current?.isConnected
              ? returnTarget.current
              : document.querySelector<HTMLElement>(".cms-heading h1");
            target?.focus({ preventScroll: true });
          }}
        >
          <div className="cms-dialog-heading">
            {drawer && (
              <div className="cms-drawer-brand">
                <img src="/images/logo.png" alt="" width={47} height={47} />
                <div>
                  <strong>TEATER GABUNG</strong>
                  <span>/ STUDIO KONTEN</span>
                </div>
              </div>
            )}
            <Dialog.Title className={drawer ? "sr-only" : undefined}>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                className="icon-button"
                aria-label="Tutup dialog"
              >
                <X />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description>{description}</Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function MediaPicker({
  media,
  pdf,
  disabled,
  label,
  onChoose,
}: {
  media: MediaItem[];
  pdf: boolean;
  disabled: boolean;
  label: string;
  onChoose: (url: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const items = media.filter(
    (m) =>
      (pdf ? m.mime === "application/pdf" : m.mime.startsWith("image/")) &&
      m.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(items.length / 24));
  const current = Math.min(page, pages - 1);
  return (
    <>
      <button
        type="button"
        className="action outline"
        aria-label={"Pilih dari pustaka: " + label}
        disabled={disabled}
        onClick={() => {
          setOpen(true);
          setQuery("");
          setPage(0);
        }}
      >
        Pilih dari pustaka<span className="sr-only">: {label}</span>
      </button>
      <CMSDialog
        open={open}
        onOpenChange={setOpen}
        title={"Pilih " + label}
        description={
          "Pilih " +
          (pdf ? "PDF" : "gambar") +
          " yang sudah diunggah. Simpan formulir untuk menerapkannya."
        }
      >
        <label className="search-field">
          <Search />
          <input
            aria-label="Cari nama file"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Cari nama file…"
          />
        </label>
        <p role="status">{items.length} file ditemukan</p>
        <div className="cms-picker-grid">
          {items.slice(current * 24, (current + 1) * 24).map((m) => (
            <button
              type="button"
              key={m.id}
              onClick={() => {
                onChoose(m.url);
                setOpen(false);
              }}
            >
              {m.mime.startsWith("image/") ? (
                <img src={m.url} alt="" loading="lazy" />
              ) : (
                <FileText />
              )}
              <span>{m.name}</span>
            </button>
          ))}
        </div>
        {!items.length && (
          <p className="empty-state">
            {query
              ? "Tidak ada file yang cocok. Coba kata lain."
              : "Belum ada file yang sesuai. Unggah melalui formulir."}
          </p>
        )}
        {pages > 1 && (
          <div className="cms-pagination">
            <button
              className="action outline"
              type="button"
              disabled={!current}
              onClick={() => setPage((p) => p - 1)}
            >
              Sebelumnya
            </button>
            <span>
              Halaman {current + 1} / {pages}
            </span>
            <button
              className="action outline"
              type="button"
              disabled={current === pages - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              Berikutnya
            </button>
          </div>
        )}
      </CMSDialog>
    </>
  );
}
