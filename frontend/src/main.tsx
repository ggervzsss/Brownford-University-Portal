import "./base.css";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Login } from "./Login";
import { request, session, type Workspace } from "./api";
import "./portal.css";
import { Portal } from "./Portal";

function App() {
  const [data, setData] = useState<Workspace>();
  const [demo, setDemo] = useState<boolean>();
  const [offline, setOffline] = useState(false);
  async function refresh() {
    const auth = await session();
    setDemo(auth.demo);
    if (auth.authenticated) {
      const records = await request<Workspace>("/workspace");
      setData({
        ...records,
        accounts: records.accounts ?? [],
        enrollments: records.enrollments ?? [],
        events: records.events ?? [],
      });
    } else setData(undefined);
  }
  useEffect(() => {
    refresh().catch(() => setOffline(true));
    const expired = () => {
      setData(undefined);
      location.hash = "";
    };
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);
  if (offline)
    return (
      <main className="loading">
        The portal is temporarily unavailable.{" "}
        <button className="link" onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    );
  if (demo === undefined)
    return <main className="loading">Opening Brownford…</main>;
  if (!data) return <Login demo={demo} refresh={refresh} />;
  return <Portal data={data} refresh={refresh} />;
}
createRoot(document.getElementById("root")!).render(<App />);
