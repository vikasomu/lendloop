import {
  Drill,
  Hammer,
  PaintRoller,
  Sprout,
  Brush,
  ToolCase,
} from "lucide-react";
import { categories } from "../lib/options";
import { Button } from "./ui/button";
import { toast } from "sonner";
import { ConvexError } from "convex/values";
import { useRef, useState } from "react";
export function Title({ name, category }: { name: string; category: string }) {
  const Icon =
    [Sprout, Drill, Hammer, Brush, PaintRoller, ToolCase][
      categories.indexOf(category)
    ] ?? ToolCase;
  return (
    <div className="row flex-nowrap!">
      <span className="icon">
        <Icon size={28} />
      </span>
      <div>
        <small>{category}</small>
        <h3>{name}</h3>
      </div>
    </div>
  );
}
export function Loading() {
  return (
    <div className="cards" role="status" aria-label="Loading tools">
      {[1, 2, 3].map((n) => (
        <article className="h-24 animate-pulse bg-stone-100!" key={n} />
      ))}
    </div>
  );
}
export function Form({
  label,
  title,
  run,
  children,
  primary = false,
}: {
  label: string;
  title: string;
  run: (data: FormData) => Promise<unknown>;
  children?: React.ReactNode;
  primary?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    [busy, set] = useState(false);
  return (
    <>
      <Button
        variant={primary ? "default" : "outline"}
        onClick={() => ref.current?.showModal()}
      >
        {label}
      </Button>
      <dialog aria-label={title} ref={ref}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            set(true);
            try {
              await run(new FormData(form));
              ref.current?.close();
              form.reset();
              toast.success("Saved");
            } catch (err) {
              toast.error(
                err instanceof ConvexError
                  ? String(err.data)
                  : "Could not save. Please retry.",
              );
            } finally {
              set(false);
            }
          }}
        >
          <h3>{title}</h3>
          {children}
          <div className="row">
            <Button disabled={busy}>{label}</Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => ref.current?.close()}
            >
              Go back
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
export function More({
  status,
  loadMore,
}: {
  status: string;
  loadMore: (n: number) => void;
}) {
  return status === "CanLoadMore" ? (
    <Button variant="outline" onClick={() => loadMore(12)}>
      Show more
    </Button>
  ) : status.startsWith("Loading") ? (
    <Loading />
  ) : null;
}
