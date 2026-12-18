import { useEffect, useState, useRef } from "react";
import { client, photo } from "./service";
const bucket = client?.storage.from("tsi-private");
export async function upload(f: FormData, id: string) {
  const files = f
    .getAll("attachments")
    .filter((x): x is File => x instanceof File && !!x.size);
  if (files.length > 4) throw Error("Quatre pièces jointes maximum.");
  const paths: string[] = [];
  for (const file of files) {
    const image = ["image/jpeg", "image/webp", "image/png"].includes(file.type);
    const ext = image
      ? "jpg"
      : file.type === "video/mp4"
        ? "mp4"
        : file.type === "application/pdf"
          ? "pdf"
          : file.type.startsWith("audio/webm")
            ? "webm"
            : "";
    if (!ext || file.size > (ext === "mp4" ? 10 : image ? 8 : 5) * 1048576)
      throw Error("Format non accepté ou taille dépassée.");
    const blob = image ? await (await fetch(await photo(file))).blob() : file;
    const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (
      (ext === "mp4" && String.fromCharCode(...head.slice(4, 8)) !== "ftyp") ||
      (ext === "pdf" && String.fromCharCode(...head.slice(0, 5)) !== "%PDF-") ||
      (ext === "webm" && head.slice(0, 4).join() !== "26,69,223,163")
    )
      throw Error("Signature du fichier invalide.");
    const path = id + "/" + crypto.randomUUID() + "." + ext;
    const res = await bucket?.upload(path, blob, {
      contentType: ext === "webm" ? "audio/webm" : blob.type,
      cacheControl: "0",
    });
    if (!res || res.error)
      throw Error(
        "Envoi refusé. Vérifie la taille, ton quota et la connexion.",
      );
    paths.push(path);
  }
  return paths;
}
export function FilePicker({ required = false }: { required?: boolean }) {
  return (
    <label>
      Jusqu’à 4 fichiers · images 8 Mo, PDF 5 Mo, MP4 10 Mo ou audio WebM 5 Mo
      <input
        type="file"
        name="attachments"
        multiple
        required={required}
        accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,audio/webm"
      />
    </label>
  );
}
export function Voice() {
  const rec = useRef<MediaRecorder | null>(null),
    file = useRef<HTMLInputElement>(null);
  const [state, set] = useState("");
  useEffect(
    () => () => {
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  async function start() {
    if (rec.current?.state === "recording") {
      rec.current.stop();
      return;
    }
    try {
      if (!MediaRecorder.isTypeSupported("audio/webm")) throw Error();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream, {
        mimeType: "audio/webm",
        audioBitsPerSecond: 48000,
      });
      rec.current = r;
      const timeout = setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 120000);
      r.onstop = () => {
        clearTimeout(timeout);
        stream.getTracks().forEach((t) => t.stop());
      };
      r.ondataavailable = ({ data }) => {
        if (!file.current) return;
        const transfer = new DataTransfer();
        transfer.items.add(
          new File([data], "vocal.webm", { type: "audio/webm" }),
        );
        file.current.files = transfer.files;
        set("Vocal prêt");
      };
      r.start();
      set("Arrêter");
    } catch {
      set("Micro indisponible");
    }
  }
  return (
    <>
      <input ref={file} name="attachments" hidden type="file" />
      <button className="light" type="button" onClick={start}>
        <i className="fa-solid fa-microphone" /> {state || "Vocal · 2 min max."}
      </button>
    </>
  );
}
function Asset({ path }: { path: string }) {
  const [src, set] = useState(""),
    [msg, say] = useState("");
  const image = path.endsWith(".jpg");
  async function load() {
    say("Chargement…");
    const r = await bucket?.download(path);
    if (!r?.data) {
      say("Fichier indisponible");
      return;
    }
    set(URL.createObjectURL(r.data));
    say("");
  }
  useEffect(() => {
    if (image && localStorage.getItem("dataSaver") !== "1") load();
  }, [image]);
  useEffect(
    () => () => {
      if (src) URL.revokeObjectURL(src);
    },
    [src],
  );
  if (!src)
    return (
      <button type="button" className="light" onClick={load}>
        {msg || "Charger · " + path.split(".").pop()?.toUpperCase()}
      </button>
    );
  if (image) return <img alt="Photo jointe" className="postimg" src={src} />;
  if (path.endsWith(".mp4"))
    return <video controls className="postimg" src={src} />;
  if (path.endsWith(".webm"))
    return <audio controls style={{ maxWidth: "100%" }} src={src} />;
  return (
    <a download="document.pdf" href={src}>
      Télécharger le PDF
    </a>
  );
}
export function Assets({ files }: { files?: string[] }) {
  return (
    <>
      {files?.map((x) => (
        <Asset key={x} path={x} />
      ))}
    </>
  );
}
export function StoryClock({ next }: { next: () => void }) {
  const [paused, pause] = useState(false),
    [time, tick] = useState(0);
  const advance = useRef(next);
  useEffect(() => {
    advance.current = next;
  }, [next]);
  useEffect(() => {
    if (paused) return;
    if (time >= 100) {
      advance.current();
      return;
    }
    const t = setTimeout(() => {
      if (!document.hidden) tick(time + 1);
      else pause(true);
    }, 100);
    return () => clearTimeout(t);
  }, [time, paused]);
  return (
    <div className="row">
      <progress className="grow" max="100" value={time} />
      <button onClick={() => pause(!paused)}>
        {paused ? "Reprendre" : "Pause"}
      </button>
      <button onClick={next}>Suivante</button>
    </div>
  );
}
