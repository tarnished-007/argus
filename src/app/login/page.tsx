import Logo from "@/components/Logo";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="grid min-h-[80vh] place-items-center">
      <form action="/api/login" method="post" className="card w-full max-w-sm rounded-3xl p-8">
        <div className="mb-8"><Logo /></div>
        <input type="hidden" name="next" value={sp.next || "/"} />
        <label className="label">Password</label>
        <input type="password" name="password" autoFocus className="input" />
        {sp.error && <p className="mt-2 text-xs text-rose-400">Wrong password</p>}
        <button className="btn-primary mt-4 w-full">Enter</button>
      </form>
    </div>
  );
}
