import { ShieldCheck } from "lucide-react";
import Logo from "@/components/Logo";
import { checkAuthorizeParams } from "@/lib/oauth";
import { currentRole } from "@/lib/role";

export const dynamic = "force-dynamic";

const KEEP = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "scope", "resource"] as const;

export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const check = await checkAuthorizeParams(sp);
  const admin = (await currentRole()) === "admin";
  let host = "";
  try { host = new URL(sp.redirect_uri || "").host; } catch { /* shown as an error below */ }

  return (
    <div className="grid min-h-[80vh] place-items-center">
      <div className="card w-full max-w-md p-7">
        <div className="mb-6"><Logo /></div>
        {"error" in check ? (
          <>
            <h1 className="text-lg font-semibold">Can&apos;t connect</h1>
            <p className="sub mt-2">{check.error}</p>
          </>
        ) : (
          <form method="post" action="/api/oauth/authorize" className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lime text-lime-ink"><ShieldCheck size={20} /></div>
              <div>
                <h1 className="text-lg font-semibold">Connect Claude to Argus?</h1>
                <p className="sub mt-1">{check.client.name || "Claude"} is asking to use Argus. After you allow it, Claude can read your ads, competitors, stores and swipe file, save ads and breakdowns, and start refreshes or live searches (it asks you first, because they use Apify credit).</p>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-white/[0.03] px-3 py-2 text-xs text-muted">
              You will be sent back to <b className="text-fg">{host}</b>
              {/^(localhost|127\.0\.0\.1|\[::1\])/.test(host) && <span className="mt-1 block text-orange-300">That is a program on this computer (for example Claude Code). Only allow it if you just started this connection yourself.</span>}
            </div>
            {KEEP.map((k) => (sp[k] ? <input key={k} type="hidden" name={k} value={sp[k]} /> : null))}
            {!admin && (
              <div>
                <label className="label">Your Argus admin password</label>
                <input name="password" type="password" className="input" autoFocus required autoComplete="current-password" />
                {sp.error === "1" && <p className="mt-1 text-xs text-rose-300">That password is not the admin password.</p>}
              </div>
            )}
            <div className="flex gap-2">
              <button name="decision" value="allow" className="btn-primary flex-1 justify-center">Allow</button>
              <button name="decision" value="deny" formNoValidate className="btn-ghost">Cancel</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
