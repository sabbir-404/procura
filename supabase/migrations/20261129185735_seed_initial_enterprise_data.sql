-- Procura Initial Organization Bootstrap (Production-Safe, Idempotent)
-- Note: Original development seed data and demo users were purged prior to production release.
-- On a fresh database, this migration initializes only the default organization record.
-- Provision the initial Administrator account separately using the Supabase Admin API or CLI.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.organizations) THEN
    INSERT INTO public.organizations (
      name,
      tin,
      bin,
      address,
      currency,
      fiscal_year,
      dofp_lead_limit,
      dofp_director_limit,
      enforce_anonymous_bidding,
      require_quorum_min_bids,
      auto_audit_identity_disclosure
    ) VALUES (
      'Procura Enterprise',
      '',
      '',
      '',
      'BDT (৳)',
      'July 1 – June 30',
      500000,
      5000000,
      true,
      3,
      true
    );
  END IF;
END $$;
