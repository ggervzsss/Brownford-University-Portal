import { usePortal } from "../context";
import { pretty } from "../components";
export function Profile() {
  const {
    data: { me },
    save,
    busy,
  } = usePortal();
  return (
    <div className="split">
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save(
            "/profile",
            Object.fromEntries(new FormData(e.currentTarget)),
          );
        }}
      >
        <h2>{me.name}</h2>
        <p>
          {me.email}
          <br />
          {pretty(me.kind)} · {me.university_id} {me.program}
        </p>
        <label>
          Mobile number
          <input
            name="phone"
            type="tel"
            maxLength={30}
            defaultValue={me.phone || ""}
          />
        </label>
        <label>
          Address
          <textarea
            name="address"
            rows={3}
            maxLength={240}
            defaultValue={me.address || ""}
          />
        </label>
        <button className="primary" disabled={busy}>
          Save profile
        </button>
      </form>
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (await save("/password", Object.fromEntries(new FormData(form))))
            form.reset();
        }}
      >
        <h2>Change password</h2>
        <label>
          Current password
          <input
            type="password"
            autoComplete="current-password"
            name="current"
            required
          />
        </label>
        <label>
          New password
          <input
            type="password"
            name="password"
            minLength={12}
            maxLength={64}
            autoComplete="new-password"
            required
          />
          <small>
            Use at least 12 characters. Changing your password signs you out on
            every device.
          </small>
        </label>
        <button className="secondary" disabled={busy}>
          Update password
        </button>
      </form>
    </div>
  );
}
