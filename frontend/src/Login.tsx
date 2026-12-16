import { useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CircleHelp,
  Eye,
  EyeOff,
  LockKeyhole,
  UserRound,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { Brand, Modal } from "./components";
import { request, session } from "./api";
import "./login.css";

const photos = [
  ["campus-background", "Main Campus"],
  ["backup-image", "University Green"],
  ["campus", "Campus Entrance"],
];
function Gallery() {
  const [slide, set] = useState(0);
  const [file, caption] = photos[slide];
  return (
    <section aria-label="Campus gallery" className="gallery">
      <img
        key={file}
        alt=""
        className="photo"
        src={"/images/" + file + ".webp"}
      />
      <Brand />
      <div className="gallery-bottom">
        <div className="ornament" aria-hidden="true">
          <i />
        </div>
        <h2>University Portal</h2>
        <p>
          Access your academic records, schedules, and university updates in one
          place.
        </p>
        <div className="photo-controls row">
          <span aria-live="polite">
            <MapPin size={17} />
            {caption}
          </span>
          <div className="arrows">
            <button
              aria-label="Previous photo"
              onClick={() => set((slide + 2) % 3)}
            >
              <ArrowLeft />
            </button>
            <button
              aria-label="Next photo"
              onClick={() => set((slide + 1) % 3)}
            >
              <ArrowRight />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Login({
  demo,
  refresh,
}: {
  demo: boolean;
  refresh: () => Promise<void>;
}) {
  const [saved] = useState(() => localStorage.getItem("brownford-id") || "");
  const [show, setShow] = useState(false);
  const [popup, setPopup] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const username = String(form.get("username")).trim();
    setBusy(true);
    setError("");
    try {
      await session();
      await request(
        "/login",
        "POST",
        new URLSearchParams({
          username,
          password: String(form.get("password")),
        }),
      );
      if (form.has("remember")) localStorage.setItem("brownford-id", username);
      else localStorage.removeItem("brownford-id");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="entrance">
      <Gallery />
      <section className="signin">
        <header>
          <button className="link" onClick={() => setPopup("Sign-in help")}>
            <CircleHelp size={18} />
            Need help?
          </button>
        </header>
        <form onSubmit={submit}>
          <h1>Welcome back</h1>
          <p>Sign in to your Brownford University account.</p>
          <label htmlFor="username">University ID or email</label>
          <div className="control">
            <UserRound />
            <input
              id="username"
              defaultValue={saved}
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              placeholder="Enter your ID or email"
              required
            />
          </div>
          <label htmlFor="password">Password</label>
          <div className="control">
            <LockKeyhole />
            <input
              type={show ? "text" : "password"}
              id="password"
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              required
            />
            <button
              type="button"
              className="icon"
              onClick={() => setShow(!show)}
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
          <div className="row options">
            <label>
              <input name="remember" type="checkbox" defaultChecked={!!saved} />
              Remember my ID
            </label>
            <button
              type="button"
              className="link"
              onClick={() => setPopup("Forgot password?")}
            >
              Forgot password?
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="primary submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ArrowRight size={20} />
          </button>
          <div className="secure">
            <ShieldCheck size={17} />
            Secure university sign-in
          </div>
        </form>
        <footer>
          © {new Date().getFullYear()} Brownford University{" "}
          <button className="link" onClick={() => setPopup("Privacy")}>
            Privacy
          </button>
        </footer>
      </section>
      {popup && (
        <Modal title={popup} close={() => setPopup("")}>
          {popup === "Privacy" ? (
            <p>
              Brownford uses a session cookie to keep you signed in. Choosing
              “Remember my ID” saves your ID or email on this browser. Your
              password is never saved by this form. Sign out when using a shared
              device.
            </p>
          ) : (
            <>
              <p>
                {popup === "Sign-in help"
                  ? "Use your assigned university ID or university email and password. "
                  : ""}
                For a password reset or a locked account, bring your university
                ID to the administration office. Staff can verify your identity
                and reset your password.
              </p>
              {demo && (
                <p>
                  <strong>Demo access</strong>
                  <br />
                  Use student, newstudent, faculty or admin with password{" "}
                  <code>Brownford!26</code>.
                </p>
              )}
            </>
          )}
        </Modal>
      )}
    </main>
  );
}
