import { useUtcDay } from "./use-utc-day";
import { usePaginatedQuery, useMutation } from "convex/react";
import { api } from "../convex/_generated/api";
import { Form, More } from "./common";
export function Requests({ view }: { view: "mine" | "incoming" | "all" }) {
  const day = useUtcDay();
  const page = usePaginatedQuery(
      api.loans.list,
      { view },
      { initialNumItems: 12 },
    ),
    change = useMutation(api.loans.change);
  return (
    <>
      <div className="cards">
        {page.results.map((l) => {
          const overdue = l.status === "approved" && l.end < day;
          const action = (
            next: "approved" | "cancelled" | "declined" | "returned",
            label: string,
          ) => (
            <Form
              label={label}
              title={label + " · " + l.name + "?"}
              run={() => change({ id: l._id, next })}
            />
          );
          return (
            <article key={l._id}>
              <div className="row justify-between">
                <h3>{l.name}</h3>
                <span
                  className={
                    "tag " + (overdue || l.status === "pending" ? "amber" : "")
                  }
                >
                  {overdue ? "Overdue" : l.status}
                </span>
              </div>
              <p>
                {l.start} → {l.end}
              </p>
              <details>
                <summary>Recent activity</summary>
                <ol>
                  {l.history.map((e) => (
                    <li key={e.time}>
                      {new Date(e.time).toLocaleString()} · {e.message}
                    </li>
                  ))}
                </ol>
              </details>
              <div className="row">
                {l.status === "pending" &&
                  (view === "mine"
                    ? action("cancelled", "Cancel request")
                    : view === "incoming" && (
                        <>
                          {action("approved", "Approve")}
                          {action("declined", "Decline")}
                        </>
                      ))}
                {l.status === "approved" &&
                  view === "incoming" &&
                  action("returned", "Mark returned")}
              </div>
            </article>
          );
        })}
      </div>
      {!page.results.length && page.status === "Exhausted" && (
        <p>No requests yet. New requests will appear here.</p>
      )}
      <More {...page} />
    </>
  );
}
export function Members({ me }: { me: string }) {
  const page = usePaginatedQuery(api.users.list, {}, { initialNumItems: 12 }),
    trust = useMutation(api.users.trust);
  return (
    <>
      <h2>Lender trust</h2>
      {page.results.map((u) => (
        <div key={u._id} className="row py-2">
          <div className="min-w-0">
            <strong>{u.listings.join(", ") || "No listings"}</strong>
            <p className="break-all">{u._id}</p>
          </div>
          {u._id === me ? (
            "Your account"
          ) : (
            <Form
              label={u.trusted ? "Remove badge" : "Mark trusted"}
              title={"Change trust for " + u._id + "?"}
              run={() => trust({ id: u._id, trusted: !u.trusted })}
            />
          )}
        </div>
      ))}
      <More {...page} />
    </>
  );
}
