# Trueverse 2.0 — Product Specification (MVP)

**Status:** Canonical for engineering  
**Aligned with:** `PRODUCT_BIBLE.md` (Trueverse 2.0)  
**Scope of this document:** MVP definition for implementation. Do not invent features beyond the Bible.

## Mission

Trueverse connects people based on what they want to accomplish next. Members describe a goal, skills they offer, help they need, and how they want to collaborate; then discover complementary people and connect by mutual consent.

## MVP features (build order)

1. **Authentication** — signup, email confirmation, login, logout, password recovery (implemented).
2. **Create My Goal (Slice 1 — current)** — authenticated members create, view, and edit their own goals.
3. **User discovery** — explainable recommendations (not in Slice 1).
4. **Mutual connections** — request / accept / decline (not in Slice 1).
5. **First collaboration action** — proposed next step on a connection (not in Slice 1).

## Slice 1 — Create My Goal

### User capabilities

An authenticated member can:

- Open `/goals/new` and save a goal.
- Enter what they want to achieve (title + description).
- Enter skills they offer and skills/help they need (from the skill catalog).
- Choose collaboration mode: remote or in-person (`local`).
- Choose visibility: **private** (default) or **discoverable**.
- List their goals at `/goals`.
- Open `/goals/[id]` to view and edit their own goal.

### Permissions and database access

- Goals default to **private** (`visibility = private`).
- Only the **owner** may create, read, update, and manage their goal rows, goal skills, and collaboration preferences.
- Other authenticated users must **not** read private goals. Discoverable goals are prepared for a later discovery slice; Slice 1 UI only shows the owner’s goals.
- All writes go through authenticated API routes with Zod validation and Supabase RLS.
- Do not use the service-role key for member goal CRUD.
- `profiles.id` remains the Auth user id; do not create a second user table.

### Out of scope (do not build in Slice 1)

Matching / discovery ranking, ratings or public scores, messaging/chat, payments/ads, connection requests, blocks UI, and deleting production data or running production migrations.

## Security baseline

- Additive migrations only; apply new schema to **trueverse-dev** only after explicit approval.
- RLS enabled on every new member-data table before exposure.
- No fake sample data in member goal screens.
- Existing auth and marketing surfaces must keep working.

## trueverse-dev migration sequence (Slice 1)

When `001` is already applied and `002`–`006` are **not** approved:

1. `007_mvp_profile_compat.sql` — harden profiles RLS, backfill Auth→profiles, restrict legacy privileged RPCs.
2. `008_goals_core.sql` — skills/goals/goal_skills/collaboration_preferences with owner-only RLS.

Do not apply `002`–`006` for Create My Goal.

## Documented conflicts (deferred past Slice 1)

These are intentional Slice 1 choices; resolve in a later slice, not by inventing features now:

1. **Discoverable SELECT.** `docs/trueverse-2-implementation-plan.md` RLS matrix allows authenticated users to read active discoverable goals (or via a safe discovery function). Slice 1 RLS is **owner-only SELECT** for all goals, including `visibility = discoverable`. Discoverable is stored for later discovery UI only.
2. **Email confirmation before discoverable.** `PRODUCT_BIBLE.md` requires email confirmation before a goal can become discoverable. Slice 1 does not gate the visibility toggle on confirmed email because discovery is not built yet.
