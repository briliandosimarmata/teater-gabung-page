"use client";
import { useEffect, useRef, useState } from "react";
import { CloudDownload, Upload, RotateCcw, Loader2 } from "lucide-react";
import { CMSDialog } from "./controls";
type Counts = { works: number; achievements: number; media: number };
type Job = {
  id: string;
  kind: "backup" | "restore";
  status: string;
  message: string;
  createdAt: string;
  expiresAt: number;
  downloadUrl: string | null;
  safetyId: string | null;
  expectedRevision: string | null;
  summary: {
    createdAt: string;
    before: Counts;
    after: Counts;
    assets: number;
    bytes: number;
  } | null;
};
const active = (j: Job) =>
  ["queued", "running", "uploading"].includes(j.status);
export function WebsiteTransfer({ generation }: { generation: string }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<Job | null>(null);
  const [word, setWord] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  async function call(path: string, method = "GET", body?: unknown) {
    const response = await fetch("/api/admin/" + path, {
      method,
      headers: {
        ...(method !== "GET" ? { "X-CMS-Generation": generation } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Proses gagal. Coba kembali.");
    return data;
  }
  async function refresh() {
    const data = (await call("transfers")) as Job[];
    if (mounted.current) setJobs(data);
  }
  useEffect(() => {
    mounted.current = true;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const response = await fetch("/api/admin/transfers", {
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok)
          throw new Error(
            data.error || "Sesi berakhir. Masuk kembali untuk melanjutkan.",
          );
        if (!stopped) setJobs(data);
      } catch (e) {
        if (!stopped) setError((e as Error).message);
      } finally {
        if (!stopped) timer = setTimeout(poll, 1800);
      }
    };
    void poll();
    return () => {
      stopped = true;
      mounted.current = false;
      clearTimeout(timer);
    };
  }, []);
  const running = busy || jobs.some(active);
  const restore =
    jobs.find((j) => j.id === selected && j.kind === "restore") ??
    jobs.find(
      (j) =>
        j.kind === "restore" &&
        ["ready_review", "needs_review", "completed"].includes(j.status),
    );
  async function backup() {
    setBusy(true);
    setError("");
    try {
      await call("backups", "POST");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function uploadZip(zip: File) {
    if (!zip.name.toLowerCase().endsWith(".zip")) {
      setError("Pilih berkas ZIP website. JSON lama tidak berisi gambar.");
      return;
    }
    if (zip.size > 1024 ** 3) {
      setError("ZIP maksimal 1 GB.");
      return;
    }
    setBusy(true);
    setError("");
    setProgress(0);
    try {
      const result = await new Promise<Job>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/admin/restores");
        xhr.setRequestHeader("Content-Type", "application/zip");
        xhr.setRequestHeader("X-CMS-Generation", generation);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable)
            setProgress(Math.round((e.loaded / e.total) * 100));
        };
        xhr.onload = () => {
          try {
            const data = JSON.parse(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300) resolve(data);
            else reject(new Error(data.error || "Unggahan gagal."));
          } catch {
            reject(
              new Error(
                "Server belum dapat menerima ZIP. Periksa batas unggahan pada server.",
              ),
            );
          }
        };
        xhr.onerror = () =>
          reject(new Error("Koneksi terputus. Unggah kembali ZIP."));
        xhr.onabort = () => reject(new Error("Unggahan dibatalkan."));
        xhr.send(zip);
      });
      if (mounted.current) {
        setSelected(result.id);
        await refresh();
      }
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      if (mounted.current) {
        setBusy(false);
        setProgress(null);
        if (file.current) file.current.value = "";
      }
    }
  }
  async function review(job: Job) {
    setBusy(true);
    setError("");
    try {
      await call("restores/" + job.id + "/review", "POST");
      setSelected(job.id);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    if (!confirm) return;
    setBusy(true);
    setError("");
    try {
      await call("restores/" + confirm.id + "/apply", "POST", {
        expectedRevision: confirm.expectedRevision,
        confirmation: word,
      });
      setConfirm(null);
      setWord("");
      await refresh();
    } catch (e) {
      setConfirm(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cms-transfers" aria-busy={running}>
      <p className="form-intro">
        Cadangkan seluruh konten terbit dan draf, pengaturan website, gambar,
        PDF, serta file pustaka yang belum digunakan.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <section className="cms-transfer-card">
        <h2>Cadangkan website</h2>
        <p>
          Unduh satu berkas ZIP. Tautan gambar eksternal, YouTube, dan Spotify
          tetap berupa tautan. Akun admin dan konfigurasi server dikelola
          terpisah.
        </p>
        <button
          className="action"
          type="button"
          disabled={running}
          onClick={backup}
        >
          <CloudDownload />
          Buat cadangan ZIP
        </button>
        <small>
          Cadangan berisi data yang sudah disimpan. Berkas unduhan tersedia
          selama 24 jam.
        </small>
      </section>
      <section className="cms-transfer-card">
        <h2>Pulihkan dari cadangan</h2>
        <p>
          Unggah ZIP website, periksa ringkasannya, lalu konfirmasikan
          pemulihan. Konten, pengaturan, dan pustaka media aktif akan diganti.
          Akun admin tetap tersedia.
        </p>
        <label className="upload-control">
          <Upload />
          Pilih ZIP website
          <input
            ref={file}
            type="file"
            accept=".zip,application/zip"
            disabled={running}
            onChange={(e) => {
              const zip = e.target.files?.[0];
              if (zip) void uploadZip(zip);
            }}
          />
        </label>
        <small>
          ZIP maksimal 1 GB · isi maksimal 2 GB · 10.000 file. Cadangan pengaman
          dibuat sebelum perubahan diterapkan.
        </small>
        {progress !== null && (
          <div role="status">
            <progress max={100} value={progress} />
            <p>
              {progress === 100
                ? "Unggahan diterima, menunggu pemeriksaan…"
                : "Mengunggah " + progress + "%"}
            </p>
          </div>
        )}
      </section>
      {restore?.summary && (
        <section className="cms-transfer-card">
          <h2>Ringkasan pemulihan</h2>
          <p>
            Cadangan dibuat{" "}
            {new Date(restore.summary.createdAt).toLocaleString("id-ID")}.
          </p>
          <table className="cms-transfer-table">
            <caption>Perubahan isi website</caption>
            <thead>
              <tr>
                <th>Konten</th>
                <th>Sekarang</th>
                <th>Dari ZIP</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["works", "Karya"],
                  ["achievements", "Prestasi"],
                  ["media", "Media"],
                ] as const
              ).map(([key, label]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  <td>{restore.summary!.before[key]}</td>
                  <td>{restore.summary!.after[key]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>{restore.summary.assets} aset gambar bawaan telah diperiksa.</p>
          {restore.status === "completed" ? (
            <>
              <p className="form-success" role="status">
                Website berhasil dipulihkan. Muat ulang CMS untuk melanjutkan
                pengelolaan.
              </p>
              <button
                type="button"
                className="action"
                onClick={() => window.location.reload()}
              >
                <RotateCcw />
                Muat ulang CMS
              </button>
            </>
          ) : (
            <div className="cms-dialog-actions">
              <button
                type="button"
                className="action outline"
                disabled={running}
                onClick={() => review(restore)}
              >
                Tinjau ulang
              </button>
              <button
                type="button"
                className="action"
                disabled={running || restore.status !== "ready_review"}
                onClick={() => {
                  setWord("");
                  setConfirm(restore);
                }}
              >
                Lanjutkan pemulihan
              </button>
            </div>
          )}
        </section>
      )}
      <section className="cms-transfer-history">
        <h2>Aktivitas & unduhan</h2>
        {!jobs.length ? (
          <p>Belum ada cadangan atau pemulihan.</p>
        ) : (
          <ul>
            {jobs.map((job) => (
              <li key={job.id}>
                <div>
                  <strong>
                    {job.kind === "backup"
                      ? "Cadangan website"
                      : "Pemulihan website"}
                  </strong>
                  <small>
                    {new Date(job.createdAt).toLocaleString("id-ID")}
                  </small>
                  <p role={active(job) ? "status" : undefined}>
                    {active(job) && <Loader2 aria-hidden="true" />}
                    {job.message}
                  </p>
                </div>
                {job.downloadUrl && (
                  <a className="action outline" href={job.downloadUrl}>
                    Unduh ZIP
                  </a>
                )}
                {job.kind === "restore" &&
                  job.summary &&
                  ["ready_review", "needs_review"].includes(job.status) && (
                    <button
                      type="button"
                      className="text-link"
                      disabled={running}
                      onClick={() => {
                        setSelected(job.id);
                        void review(job);
                      }}
                    >
                      Tinjau
                    </button>
                  )}
                {job.safetyId && !active(job) && job.status !== "expired" && (
                  <a
                    className="text-link"
                    href={"/api/admin/transfers/" + job.safetyId + "/download"}
                  >
                    Unduh cadangan pengaman
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <CMSDialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirm(null);
        }}
        title="Pulihkan website?"
        description="Semua konten, pengaturan website, dan pustaka media aktif akan diganti oleh isi ZIP. Cadangan pengaman harus berhasil dibuat sebelum pemulihan dimulai."
      >
        <label className="cms-field">
          <span>Ketik PULIHKAN untuk melanjutkan</span>
          <input
            value={word}
            onChange={(e) => setWord(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <div className="cms-dialog-actions">
          <button
            type="button"
            className="action"
            disabled={busy || word !== "PULIHKAN"}
            onClick={apply}
          >
            Buat cadangan pengaman & pulihkan
          </button>
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => setConfirm(null)}
          >
            Batal
          </button>
        </div>
      </CMSDialog>
    </div>
  );
}
