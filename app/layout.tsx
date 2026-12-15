import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "sonner";
import "./style.css";
export const metadata = {
  title: "LendLoop · Neighborhood tool library",
  description: "Borrow what you need. Lend what you don't.",
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider>
          {children}
          <Toaster richColors />
        </ClerkProvider>
      </body>
    </html>
  );
}
