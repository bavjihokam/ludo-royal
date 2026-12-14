import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import RegisterForm from "./RegisterForm";

export const dynamic = "force-dynamic";

export default async function RegisterPage({ searchParams }) {
  const user = await getCurrentUser();
  if (user) redirect("/");
  const sp = (await searchParams) || {};
  const initialRef = typeof sp.ref === "string" ? sp.ref.trim().toUpperCase().slice(0, 16) : "";

  return (
    <main className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
      <RegisterForm initialRef={initialRef} />
    </main>
  );
}
