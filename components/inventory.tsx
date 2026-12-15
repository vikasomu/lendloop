import { useUtcDay } from "./use-utc-day";
import { useMutation, usePaginatedQuery } from "convex/react";
import { useState } from "react";
import { BadgeCheck } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";
import { categories, conditions } from "../lib/options";
import { Form, Title, More } from "./common";
export function Listing({ tool }: { tool?: Omit<Doc<"tools">, "owner"> }) {
  const save = useMutation(api.tools.save);
  return (
    <Form
      key={JSON.stringify(tool)}
      label={tool ? "Edit" : "List a tool"}
      title={tool ? "Edit listing" : "Share a tool"}
      primary={!tool}
      run={(d) =>
        save({
          id: tool?._id,
          name: String(d.get("name")),
          category: String(d.get("category")),
          condition: String(d.get("condition")),
          description: String(d.get("description")),
        })
      }
    >
      <label>
        Tool name (public)
        <input name="name" required maxLength={64} defaultValue={tool?.name} />
      </label>
      <label>
        Category
        <select name="category" defaultValue={tool?.category}>
          {categories.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Condition
        <select name="condition" defaultValue={tool?.condition}>
          {conditions.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <p>Keep personal details and contact information out of your listing.</p>
      <label>
        Description
        <textarea
          name="description"
          required
          maxLength={320}
          defaultValue={tool?.description}
        />
      </label>
    </Form>
  );
}
export function Inventory({ mine, admin }: { mine: boolean; admin: boolean }) {
  const [category, filter] = useState(""),
    [stock, set] = useState("");
  const items = usePaginatedQuery(
    api.tools.browse,
    {
      mine,
      category: category || undefined,
      available: stock ? stock === "Available" : undefined,
    },
    { initialNumItems: 12 },
  );
  const remove = useMutation(api.tools.remove),
    request = useMutation(api.loans.request);
  const today = useUtcDay();
  return (
    <>
      {!mine && (
        <div className="row">
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            aria-label="Availability"
            value={stock}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">Any availability</option>
            <option>Available</option>
            <option>Booked</option>
          </select>
        </div>
      )}
      <div className="cards">
        {items.results.map((t) => (
          <article key={t._id}>
            <Title {...t} />
            <p>{t.description}</p>
            <div className="row">
              <span className={"tag " + (t.available ? "" : "amber")}>
                {t.available ? "Available" : "Booked"}
              </span>
              {t.condition}
              {t.trusted && (
                <span className="tag">
                  <BadgeCheck size={16} />
                  Trusted Lender
                </span>
              )}
            </div>
            <div className="row">
              {t.mine ? (
                <Listing tool={t} />
              ) : (
                <Form
                  primary
                  label="Request to borrow"
                  title={t.name}
                  run={(d) =>
                    request({
                      tool: t._id,
                      start: String(d.get("start")),
                      end: String(d.get("end")),
                    })
                  }
                >
                  <p>
                    Dates include pickup and return days (UTC). The lender
                    confirms availability.
                  </p>
                  <label>
                    Pickup
                    <input type="date" name="start" min={today} required />
                  </label>
                  <label>
                    Return date
                    <input type="date" name="end" min={today} required />
                  </label>
                </Form>
              )}
              {(admin || t.mine) && (
                <Form
                  label="Remove"
                  title={"Remove " + t.name + "?"}
                  run={() => remove({ id: t._id })}
                />
              )}
            </div>
          </article>
        ))}
      </div>
      {!items.results.length && items.status === "Exhausted" && (
        <p>
          {mine
            ? "List a tool to start lending."
            : "No matching tools. Try another category."}
        </p>
      )}
      <More {...items} />
    </>
  );
}
