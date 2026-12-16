import "./base.css";
import { createRoot } from "react-dom/client";
import { lazy, Suspense, useEffect, useState } from "react";
import { Login } from "./Login";
import { request, session, type Workspace } from "./api";
import "./portal.css";
import "./workflows.css";
import { HashRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const client = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 15000, refetchOnWindowFocus: false },
  },
});
const Portal = lazy(() =>
  import("./Portal").then((m) => ({ default: m.Portal })),
);

function App() {
  const [data, setData] = useState<Workspace>();
  const [demo, setDemo] = useState<boolean>();
  const [offline, setOffline] = useState(false);
  async function refresh() {
    const auth = await session();
    setDemo(auth.demo);
    if (auth.authenticated) {
      const [me, terms] = await Promise.all([
        request<Workspace["me"]>("/me"),
        request<Workspace["terms"]>("/terms"),
      ]);
      setData({ me, terms });
      await client.invalidateQueries();
    } else {
      client.clear();
      setData(undefined);
    }
  }
  useEffect(() => {
    refresh().catch(() => setOffline(true));
    const expired = () => {
      client.clear();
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
  return (
    <Suspense fallback={<main className="loading">Opening your portal…</main>}>
      <Portal data={data} refresh={refresh} />
    </Suspense>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <HashRouter>
      <App />
    </HashRouter>
  </QueryClientProvider>,
);
