"use server";

import { redirect } from "next/navigation";
import { login, logout } from "@/lib/auth";

export type LoginState = { error?: string; login?: string };

export async function loginAction(_: LoginState, form: FormData): Promise<LoginState> {
  const name = String(form.get("login") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "/");
  if (!name || !password) return { error: "Saisissez votre identifiant et votre mot de passe.", login: name };
  const r = await login(name, password);
  if (r === "locked") return { error: "Trop de tentatives. Réessayez dans 15 minutes.", login: name };
  if (r === "disabled") return { error: "Ce compte est désactivé. Contactez l'administrateur.", login: name };
  if (r === "invalid") return { error: "Identifiant ou mot de passe incorrect.", login: name };
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
