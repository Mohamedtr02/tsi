import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const client = url
  ? createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { flowType: "pkce", storageKey: "tsi-connect-auth" },
    })
  : null;
export type Member = {
  id: string;
  name: string;
  promo: number;
  bio: string;
  pic: string;
  state: string;
  privilege: string;
  active: boolean;
  visible: boolean;
  dm: boolean;
};
export type Item = {
  id: string;
  author: string;
  body: string;
  kind: string;
  media: string;
  files?: string[];
  target: string;
  parent: string;
  created: string;
  moment: string;
  actions?: { actor: string; kind: string; choice: string }[];
};
export type Data = {
  me: string;
  state: string;
  people: Member[];
  items: Item[];
  links?: { dest: string; kind: string }[];
  admin?: Member[];
  audit?: unknown[];
};
export type Payload = Record<string, unknown>;
export async function request(p: Payload): Promise<Data> {
  if (client) {
    const { data, error } = await client.rpc("connect_tsi", { p });
    if (error) throw Error(error.message);
    return data;
  }
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(p),
  });
  if (res.status === 403)
    throw Error("Configurez Supabase ou activez la démo locale.");
  const data = await res.json();
  if (data.error) throw Error(data.error);
  return data;
}
export async function photo(f: File, size = 1050) {
  if (!f?.size) return "";
  if (f.size > 8000000) throw Error("Maximum 8 Mo");
  const img = await createImageBitmap(f),
    c = document.createElement("canvas"),
    s = Math.min(1, size / Math.max(img.width, img.height));
  c.width = img.width * s;
  c.height = img.height * s;
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const src = c.toDataURL("image/jpeg", 0.72);
  if (src.length > 450000) throw Error("Photo trop lourde après compression");
  return src;
}
