import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import RegisterForm from "./RegisterForm";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");

  return (
    <main className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
      <RegisterForm />
    </main>
  );
}
