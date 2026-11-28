import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { listActiveSkills } from "@/lib/goal-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonError("Authentication required.", 401);
  }

  try {
    const skills = await listActiveSkills(supabase);
    return NextResponse.json({ skills });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load skills.", 500);
  }
}
