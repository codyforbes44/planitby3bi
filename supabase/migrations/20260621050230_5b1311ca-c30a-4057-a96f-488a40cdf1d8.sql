
-- Allow family members to read their family row (in addition to owner FOR ALL policy)
CREATE POLICY "members read family" ON public.families FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.user_id = auth.uid() AND s.family_id = families.id
  ));

-- Allow invited users to read invitations addressed to their email
CREATE POLICY "invitee reads own invites" ON public.family_invitations FOR SELECT TO authenticated
  USING (lower(email) = lower(coalesce((auth.jwt() ->> 'email'),'')));

-- Entitlements with family-seat inheritance
CREATE OR REPLACE FUNCTION public.current_entitlements()
RETURNS TABLE (
  plan text,
  status text,
  trial_ends_at timestamptz,
  is_premium boolean,
  is_trialing boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  me record;
  ow record;
BEGIN
  IF uid IS NULL THEN
    RETURN QUERY SELECT 'free'::text, 'expired'::text, NULL::timestamptz, false, false;
    RETURN;
  END IF;
  SELECT * INTO me FROM public.subscriptions WHERE user_id = uid LIMIT 1;
  IF me IS NULL THEN
    RETURN QUERY SELECT 'free'::text, 'expired'::text, NULL::timestamptz, false, false;
    RETURN;
  END IF;
  IF me.seat_role = 'member' AND me.family_id IS NOT NULL THEN
    SELECT s.* INTO ow
    FROM public.families f
    JOIN public.subscriptions s ON s.user_id = f.owner_id
    WHERE f.id = me.family_id
    LIMIT 1;
    IF ow.user_id IS NOT NULL THEN
      RETURN QUERY SELECT
        'family'::text,
        ow.status,
        ow.trial_ends_at,
        (ow.status = 'active' AND ow.plan = 'family')
          OR (ow.status = 'trialing' AND ow.trial_ends_at > now()),
        (ow.status = 'trialing' AND ow.trial_ends_at > now());
      RETURN;
    END IF;
  END IF;
  RETURN QUERY SELECT
    me.plan,
    me.status,
    me.trial_ends_at,
    (me.status = 'active' AND me.plan IN ('pro','family'))
      OR (me.status = 'trialing' AND me.trial_ends_at > now()),
    (me.status = 'trialing' AND me.trial_ends_at > now());
END;
$$;
GRANT EXECUTE ON FUNCTION public.current_entitlements() TO authenticated;

-- Ensure a family exists for an owner on the family plan
CREATE OR REPLACE FUNCTION public.ensure_family_for_owner()
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  fam_id uuid;
  sub record;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO sub FROM public.subscriptions WHERE user_id = uid;
  IF sub.plan <> 'family' THEN RAISE EXCEPTION 'family plan required'; END IF;
  IF sub.seat_role <> 'owner' THEN RAISE EXCEPTION 'only owner can create family'; END IF;
  IF sub.family_id IS NOT NULL THEN RETURN sub.family_id; END IF;
  INSERT INTO public.families (owner_id, name, seat_limit)
  VALUES (uid, 'My Family', 5)
  RETURNING id INTO fam_id;
  UPDATE public.subscriptions SET family_id = fam_id WHERE user_id = uid;
  RETURN fam_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.ensure_family_for_owner() TO authenticated;

-- Count current seats (owner + accepted members)
CREATE OR REPLACE FUNCTION public.family_seat_count(_family_id uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM public.subscriptions
  WHERE family_id = _family_id;
$$;
GRANT EXECUTE ON FUNCTION public.family_seat_count(uuid) TO authenticated;

-- Invite a family member by email (owner only)
CREATE OR REPLACE FUNCTION public.invite_family_member(_email text)
RETURNS public.family_invitations
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  fam record;
  seats int;
  pending int;
  inv public.family_invitations;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF _email IS NULL OR length(trim(_email)) = 0 THEN RAISE EXCEPTION 'email required'; END IF;
  SELECT * INTO fam FROM public.families WHERE owner_id = uid LIMIT 1;
  IF fam.id IS NULL THEN RAISE EXCEPTION 'no family'; END IF;
  SELECT public.family_seat_count(fam.id) INTO seats;
  SELECT count(*) INTO pending FROM public.family_invitations
    WHERE family_id = fam.id AND accepted_at IS NULL AND expires_at > now();
  IF (seats + pending) >= fam.seat_limit THEN
    RAISE EXCEPTION 'seat limit reached';
  END IF;
  INSERT INTO public.family_invitations (family_id, invited_by, email)
  VALUES (fam.id, uid, lower(trim(_email)))
  RETURNING * INTO inv;
  RETURN inv;
END;
$$;
GRANT EXECUTE ON FUNCTION public.invite_family_member(text) TO authenticated;

-- Accept an invitation: signed-in user joins the family
CREATE OR REPLACE FUNCTION public.accept_family_invitation(_token text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  uemail text := lower(coalesce((auth.jwt() ->> 'email'),''));
  inv record;
  fam record;
  seats int;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO inv FROM public.family_invitations WHERE token = _token LIMIT 1;
  IF inv.id IS NULL THEN RAISE EXCEPTION 'invitation not found'; END IF;
  IF inv.accepted_at IS NOT NULL THEN RAISE EXCEPTION 'invitation already used'; END IF;
  IF inv.expires_at < now() THEN RAISE EXCEPTION 'invitation expired'; END IF;
  IF lower(inv.email) <> uemail THEN RAISE EXCEPTION 'invitation email does not match'; END IF;
  SELECT * INTO fam FROM public.families WHERE id = inv.family_id;
  IF fam.id IS NULL THEN RAISE EXCEPTION 'family not found'; END IF;
  SELECT public.family_seat_count(fam.id) INTO seats;
  IF seats >= fam.seat_limit THEN RAISE EXCEPTION 'seat limit reached'; END IF;

  -- Upsert subscription as member of family
  INSERT INTO public.subscriptions (user_id, plan, status, family_id, seat_role, trial_ends_at)
  VALUES (uid, 'family', 'active', fam.id, 'member', NULL)
  ON CONFLICT (user_id) DO UPDATE SET
    plan = 'family',
    status = 'active',
    family_id = fam.id,
    seat_role = 'member',
    trial_ends_at = NULL,
    updated_at = now();

  UPDATE public.family_invitations SET accepted_at = now() WHERE id = inv.id;
  RETURN fam.id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.accept_family_invitation(text) TO authenticated;

-- Owner removes a member seat
CREATE OR REPLACE FUNCTION public.revoke_family_member(_member uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  fam record;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO fam FROM public.families WHERE owner_id = uid LIMIT 1;
  IF fam.id IS NULL THEN RAISE EXCEPTION 'no family'; END IF;
  IF _member = uid THEN RAISE EXCEPTION 'cannot remove owner'; END IF;
  UPDATE public.subscriptions
  SET family_id = NULL, seat_role = 'owner', plan = 'free', status = 'expired',
      trial_ends_at = NULL, updated_at = now()
  WHERE user_id = _member AND family_id = fam.id AND seat_role = 'member';
END;
$$;
GRANT EXECUTE ON FUNCTION public.revoke_family_member(uuid) TO authenticated;

-- Member leaves the family on their own
CREATE OR REPLACE FUNCTION public.leave_family()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  UPDATE public.subscriptions
  SET family_id = NULL, seat_role = 'owner', plan = 'free', status = 'expired',
      trial_ends_at = NULL, updated_at = now()
  WHERE user_id = uid AND seat_role = 'member';
END;
$$;
GRANT EXECUTE ON FUNCTION public.leave_family() TO authenticated;

-- List family members for the owner (returns user_id + role + joined_at)
CREATE OR REPLACE FUNCTION public.family_members_for_owner()
RETURNS TABLE (user_id uuid, seat_role text, joined_at timestamptz, email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  fam record;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO fam FROM public.families WHERE owner_id = uid LIMIT 1;
  IF fam.id IS NULL THEN RETURN; END IF;
  RETURN QUERY
  SELECT s.user_id, s.seat_role, s.updated_at AS joined_at,
         (SELECT u.email FROM auth.users u WHERE u.id = s.user_id) AS email
  FROM public.subscriptions s
  WHERE s.family_id = fam.id
  ORDER BY (s.seat_role = 'owner') DESC, s.updated_at ASC;
END;
$$;
GRANT EXECUTE ON FUNCTION public.family_members_for_owner() TO authenticated;

-- Invitation by token lookup (for accept page UX) — security definer, by token only
CREATE OR REPLACE FUNCTION public.get_invitation_by_token(_token text)
RETURNS TABLE (id uuid, family_id uuid, family_name text, email text, expires_at timestamptz, accepted_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT i.id, i.family_id, f.name AS family_name, i.email, i.expires_at, i.accepted_at
  FROM public.family_invitations i
  JOIN public.families f ON f.id = i.family_id
  WHERE i.token = _token
  LIMIT 1;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_invitation_by_token(text) TO anon, authenticated;
