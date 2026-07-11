-- Enable Row Level Security on all tables
ALTER TABLE "Organization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrgOwner" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrgMembership" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Team" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TeamMembership" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Board" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Card" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CardAssignee" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Label" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CardLabel" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WipLimit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Attachment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Comment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ActivityLog" ENABLE ROW LEVEL SECURITY;

-- Organization Policies
CREATE POLICY "Orgs are viewable by owners and members" ON "Organization"
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM "OrgOwner" WHERE "OrgOwner"."orgId" = "Organization"."id" AND "OrgOwner"."userId" = auth.uid()) OR
    EXISTS (SELECT 1 FROM "OrgMembership" WHERE "OrgMembership"."orgId" = "Organization"."id" AND "OrgMembership"."userId" = auth.uid())
  );

-- Team Policies
CREATE POLICY "Teams are viewable by org owners and team members" ON "Team"
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM "OrgOwner" WHERE "OrgOwner"."orgId" = "Team"."orgId" AND "OrgOwner"."userId" = auth.uid()) OR
    EXISTS (SELECT 1 FROM "TeamMembership" WHERE "TeamMembership"."teamId" = "Team"."id" AND "TeamMembership"."userId" = auth.uid())
  );

-- Board Policies
CREATE POLICY "Boards are viewable by team members" ON "Board"
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM "TeamMembership" WHERE "TeamMembership"."teamId" = "Board"."teamId" AND "TeamMembership"."userId" = auth.uid()) OR
    EXISTS (SELECT 1 FROM "Team" JOIN "OrgOwner" ON "Team"."orgId" = "OrgOwner"."orgId" WHERE "Team"."id" = "Board"."teamId" AND "OrgOwner"."userId" = auth.uid())
  );

-- Card Policies
CREATE POLICY "Cards are viewable by team members" ON "Card"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "Board" 
      JOIN "TeamMembership" ON "Board"."teamId" = "TeamMembership"."teamId" 
      WHERE "Board"."id" = "Card"."boardId" AND "TeamMembership"."userId" = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM "Board"
      JOIN "Team" ON "Board"."teamId" = "Team"."id"
      JOIN "OrgOwner" ON "Team"."orgId" = "OrgOwner"."orgId"
      WHERE "Board"."id" = "Card"."boardId" AND "OrgOwner"."userId" = auth.uid()
    )
  );

-- Note: In Sprintify, most insert/update/delete operations bypass RLS by using the 
-- service_role key in Server Actions because of complex role-based logic (e.g. CAN_EDIT_BOARD_SETTINGS) 
-- that is too complex for standard RLS policies without incurring massive query overhead. 
-- RLS here primarily guarantees read-safety for client-side direct subscriptions (Supabase Realtime).
