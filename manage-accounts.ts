import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://sti-9m3.pages.dev";
const cors = {
  "Access-Control-Allow-Origin": SITE,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply({ error: "Not allowed" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const token = request.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return reply({ error: "Log in again" }, 401);
  const { data: caller } = await db.from("profiles").select("role, active").eq("id", user.id).single();
  if (caller?.role !== "admin" || !caller.active) return reply({ error: "Administrators only" }, 403);

  const body = await request.json().catch(() => ({}));
  const password = String(body.password ?? "");
  if (body.action !== "delete" && (password.length < 10 || password.length > 72)) return reply({ error: "Password must be 10 to 72 characters" }, 400);

  if (body.action === "create") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const name = String(body.name ?? "").trim().slice(0, 40);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) return reply({ error: "Enter a name and a valid email" }, 400);
    if (!["buyer", "seller"].includes(body.role)) return reply({ error: "Choose buyer or seller" }, 400);
    const studentId = String(body.student_id ?? "").trim().slice(0, 20);
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name, must_change: true } });
    if (error) return reply({ error: error.message }, 400);
    const { error: roleError } = await db.from("profiles").update({ role: body.role, student_id: studentId }).eq("id", data.user.id);
    if (roleError) {
      await db.auth.admin.deleteUser(data.user.id);
      return reply({ error: "Not created. Check that the student ID is not already used." }, 400);
    }
    return reply({ ok: true });
  }

  if (body.action === "reset") {
    const { data: target } = await db.from("profiles").select("role").eq("id", String(body.id)).single();
    if (!target || target.role === "admin") return reply({ error: "That account cannot be reset here" }, 403);
    const { error } = await db.auth.admin.updateUserById(String(body.id), { password, user_metadata: { must_change: true } });
    return error ? reply({ error: error.message }, 400) : reply({ ok: true });
  }

  if (body.action === "delete") {
    const id = String(body.id);
    const { data: target } = await db.from("profiles").select("role").eq("id", id).single();
    if (!target || target.role === "admin") return reply({ error: "Administrator accounts cannot be deleted here. Change the role first." }, 403);
    const { data: left, error: checkError } = await db.from("orders").select("id").eq("buyer_id", id).limit(1);
    if (checkError || left.length) return reply({ error: "This account still has orders. Remove them first." }, 409);
    const { error } = await db.auth.admin.deleteUser(id);
    return error ? reply({ error: error.message }, 400) : reply({ ok: true });
  }

  return reply({ error: "Unknown action" }, 400);
});
