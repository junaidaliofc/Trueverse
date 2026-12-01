import { requireProfile } from "@/lib/auth";
import { ProfileForm } from "@/components/profile-form";
import { LogoutButton } from "@/components/auth/logout-button";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const { profile } = await requireProfile();

  return (
    <div className="mx-auto max-w-lg space-y-6 sm:max-w-2xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">Profile</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">Your account</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Update your name and photo. Goals stay private by default.
          </p>
        </div>
        <LogoutButton />
      </div>

      <ProfileForm profile={profile} />
    </div>
  );
}
