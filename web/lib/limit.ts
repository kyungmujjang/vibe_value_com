// 하루 이용 횟수 제한 (DB: public.bump_limit). 서버리스는 서버마다 메모리가 따로라 메모리 제한만으로는 새어 나감.
import "server-only";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";

/** 이번 요청을 세고 limit 안이면 true, 넘으면 false. DB에 못 닿으면 null (부르는 쪽이 막음). */
export async function bumpLimit(key: string, limit: number): Promise<boolean | null> {
  if (!URL_ || !SECRET) return null;
  try {
    const res = await fetch(`${URL_}/rest/v1/rpc/bump_limit`, {
      method: "POST",
      headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_key: key.slice(0, 128), p_limit: limit }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const ok = await res.json();
    return ok === true ? true : ok === false ? false : null;
  } catch {
    return null;
  }
}
