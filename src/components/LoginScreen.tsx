import { useAuthStore } from "../store/auth";

export function LoginScreen() {
  const status = useAuthStore((s) => s.status);
  const errorMessage = useAuthStore((s) => s.errorMessage);
  const signIn = useAuthStore((s) => s.signInWithGitHub);

  const busy = status === "signing-in";

  return (
    <div className="login">
      <div className="login__card">
        <div className="login__brand">
          <span className="login__logo" />
          <span className="login__name">Vibemind</span>
        </div>
        <h1 className="login__heading">Sign in to sync your team</h1>
        <p className="login__sub">
          Tasks en workspaces worden gedeeld met je team. Skills en panes
          blijven lokaal.
        </p>
        <button
          type="button"
          className="login__btn"
          disabled={busy}
          onClick={() => {
            signIn().catch(() => undefined);
          }}
        >
          {busy ? "Wachten op browser…" : "Sign in with GitHub"}
        </button>
        {busy && (
          <p className="login__hint">
            Vibemind opent je browser. Voltooi de login en kom terug — dit
            venster reageert automatisch.
          </p>
        )}
        {errorMessage && (
          <div className="login__error">
            <strong>Login mislukt.</strong> {errorMessage}
          </div>
        )}
      </div>
    </div>
  );
}
