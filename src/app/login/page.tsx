import { Radar } from "lucide-react";
import { APP_NAME } from "@/lib/brand";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="grid min-h-[80vh] place-items-center">
      <form action="/api/login" method="post" className="card w-full max-w-sm p-8">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-brand to-hot"><Radar size={18} className="text-white" /></div>
          <div className="text-lg font-semibold">{APP_NAME}</div>
        </div>
        <input type="hidden" name="next" value={sp.next || "/"} />
        <label className="label">Password</label>
        <input type="password" name="password" autoFocus className="input" />
        {sp.error && <p className="mt-2 text-xs text-rose-600">Wrong password</p>}
        <button className="btn-primary mt-4 w-full">Enter</button>
      </form>
    </div>
  );
}
