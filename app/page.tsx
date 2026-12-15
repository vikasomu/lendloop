"use client";
import { useState, useEffect } from "react";
import { SignInButton, useAuth, UserButton } from "@clerk/nextjs";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import {
  ConvexReactClient,
  useQuery,
  useConvexAuth,
  useMutation,
} from "convex/react";
import { api } from "../convex/_generated/api";
import { ArrowRight, RefreshCw } from "lucide-react";
import { Button } from "../components/ui/button";
import { Title, Loading } from "../components/common";
import { Inventory, Listing } from "../components/inventory";
import { Members, Requests } from "../components/requests";
import { Toolbox } from "../components/art";
const client = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
const brand = (
  <div className="row text-2xl font-bold tracking-tight">
    <RefreshCw className="bg-primary text-white rounded-xl p-2" size={40} />
    LendLoop
  </div>
);
function Landing() {
  const tools = useQuery(api.tools.preview);
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(true), 12000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <header>
        {brand}
        <SignInButton mode="modal">
          <Button variant="outline">Sign in</Button>
        </SignInButton>
      </header>
      <section className="hero">
        <div>
          <small>Neighborhood tool library</small>
          <h1 className="mt-4">
            Borrow what you need.
            <br />
            <i className="text-[#427457]">Lend what you don’t.</i>
          </h1>
          <p>
            Pick a tool, request your dates and arrange pickup with a neighbor.
            Return it when you’re done.
          </p>
          <SignInButton mode="modal">
            <Button>
              Sign in to lend or borrow <ArrowRight />
            </Button>
          </SignInButton>
        </div>
        <Toolbox />
      </section>
      <h2>Available nearby</h2>
      {!tools && delayed ? (
        <p role="alert">
          The library is taking longer than expected. Check your connection or{" "}
          <button
            className="underline"
            onClick={() => window.location.reload()}
          >
            reload the page
          </button>
          .
        </p>
      ) : !tools ? (
        <Loading />
      ) : tools.length ? (
        <div className="cards">
          {tools.map((t, i) => (
            <article key={i}>
              <Title {...t} />
            </article>
          ))}
        </div>
      ) : (
        <p className="panel">
          The shelf is empty. Sign in to share the first tool.
        </p>
      )}
    </>
  );
}
function Dashboard() {
  const me = useQuery(api.users.me),
    [tab, go] = useState("Dashboard");
  if (!me) return <Loading />;
  return (
    <>
      <header>
        {brand}
        <div className="row">
          <Listing />
          <UserButton />
        </div>
      </header>
      <nav>
        {[
          "Dashboard",
          "Browse Tools",
          "My Listings",
          "My Requests",
          "Incoming Requests",
          ...(me.admin ? ["Admin Dashboard"] : []),
        ].map((x) => (
          <Button
            aria-pressed={tab === x}
            variant={tab === x ? "default" : "ghost"}
            key={x}
            onClick={() => go(x)}
          >
            {x}
          </Button>
        ))}
      </nav>
      <h1>{tab}</h1>
      <div className="mt-6">
        {tab === "Dashboard" && (
          <>
            <h2>Incoming requests</h2>
            <Requests view="incoming" />
            <h2>My requests</h2>
            <Requests view="mine" />
          </>
        )}
        {["Browse Tools", "My Listings"].includes(tab) && (
          <Inventory key={tab} mine={tab === "My Listings"} admin={me.admin} />
        )}
        {tab === "My Requests" && <Requests view="mine" />}
        {tab === "Incoming Requests" && <Requests view="incoming" />}
        {tab === "Admin Dashboard" && me.admin && (
          <>
            <h2>All loans</h2>
            <Requests view="all" />
            <Members me={me.id} />
          </>
        )}
      </div>
    </>
  );
}
function Account() {
  const register = useMutation(api.users.register),
    [state, set] = useState("loading");
  useEffect(() => {
    register({}).then(
      () => set("ready"),
      () => set("failed"),
    );
  }, [register]);
  return state === "ready" ? (
    <Dashboard />
  ) : state === "failed" ? (
    <p>Account setup failed. Please refresh.</p>
  ) : (
    <Loading />
  );
}
function Home() {
  const { isAuthenticated, isLoading } = useConvexAuth(),
    { isSignedIn, userId } = useAuth();
  if (isLoading) return <Loading />;
  if (isSignedIn && !isAuthenticated)
    return (
      <header>
        {brand}
        <p>Unable to verify your session. Sign out and retry.</p>
        <UserButton />
      </header>
    );
  return isAuthenticated ? <Account key={userId} /> : <Landing />;
}
export default function Page() {
  return (
    <ConvexProviderWithClerk client={client} useAuth={useAuth}>
      <main>
        <Home />
      </main>
    </ConvexProviderWithClerk>
  );
}
