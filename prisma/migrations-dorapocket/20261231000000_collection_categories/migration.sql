-- Keep legacy library and mcp keys readable. Re-running after the hosted rollout is a no-op.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'dorapocket."Tool"'::regclass
      AND conname = 'Tool_resourceType_check'
      AND pg_get_constraintdef(oid) NOT LIKE '%''official''%'
  ) THEN
    ALTER TABLE dorapocket."Tool"
      DROP CONSTRAINT "Tool_resourceType_check",
      ADD CONSTRAINT "Tool_resourceType_check" CHECK ("resourceType" IN (
        'website','software','github','skill','mcp','library','documentation',
        'marketplace','inspiration','other','news','official'
      ));
  END IF;
END $$;
