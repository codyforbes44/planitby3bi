
-- Helper: advance a date by a recurrence interval until it's >= today
CREATE OR REPLACE FUNCTION public.advance_recurrence(_d date, _r text)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  step interval;
  out_d date := _d;
  today date := (now() AT TIME ZONE 'UTC')::date;
BEGIN
  IF _d IS NULL OR _r IS NULL OR _r = 'none' THEN RETURN _d; END IF;
  step := CASE _r
    WHEN 'daily'   THEN interval '1 day'
    WHEN 'weekly'  THEN interval '1 week'
    WHEN 'monthly' THEN interval '1 month'
    WHEN 'yearly'  THEN interval '1 year'
    ELSE NULL
  END;
  IF step IS NULL THEN RETURN _d; END IF;
  WHILE out_d < today LOOP
    out_d := (out_d + step)::date;
  END LOOP;
  RETURN out_d;
END $$;

-- Main rollover function: bump overdue, still-open recurring items forward.
CREATE OR REPLACE FUNCTION public.roll_recurring_items()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  today date := (now() AT TIME ZONE 'UTC')::date;
  p_count int := 0;
  t_count int := 0;
  e_count int := 0;
BEGIN
  WITH upd AS (
    UPDATE public.priorities
       SET due_date = public.advance_recurrence(due_date, recurrence)
     WHERE recurrence <> 'none'
       AND done = false
       AND deleted_at IS NULL
       AND due_date IS NOT NULL
       AND due_date < today
    RETURNING 1
  ) SELECT count(*) INTO p_count FROM upd;

  WITH upd AS (
    UPDATE public.tasks
       SET due_date = public.advance_recurrence(due_date, recurrence)
     WHERE recurrence <> 'none'
       AND done = false
       AND deleted_at IS NULL
       AND due_date IS NOT NULL
       AND due_date < today
    RETURNING 1
  ) SELECT count(*) INTO t_count FROM upd;

  WITH upd AS (
    UPDATE public.expenses
       SET due_date = public.advance_recurrence(due_date, recurrence)
     WHERE recurrence <> 'none'
       AND paid = false
       AND archived_at IS NULL
       AND due_date IS NOT NULL
       AND due_date < today
    RETURNING 1
  ) SELECT count(*) INTO e_count FROM upd;

  INSERT INTO public.admin_audit_log (actor, action, target_user, details)
  VALUES (NULL, 'roll_recurring_items', NULL,
    jsonb_build_object('priorities', p_count, 'tasks', t_count, 'expenses', e_count, 'ran_at', now()));

  RETURN jsonb_build_object('priorities', p_count, 'tasks', t_count, 'expenses', e_count);
END $$;

REVOKE ALL ON FUNCTION public.roll_recurring_items() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.roll_recurring_items() TO service_role;

-- Schedule daily via pg_cron (pure SQL, no HTTP needed).
CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'roll-recurring-items-daily') THEN
    PERFORM cron.unschedule('roll-recurring-items-daily');
  END IF;
  PERFORM cron.schedule(
    'roll-recurring-items-daily',
    '10 0 * * *',
    $cron$ SELECT public.roll_recurring_items(); $cron$
  );
END $$;
