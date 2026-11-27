-- CreateTable
CREATE TABLE "list_invitations" (
    "id" UUID NOT NULL,
    "list_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "created_by_id" UUID,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "list_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "list_invitations_token_hash_key" ON "list_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "list_invitations_list_id_idx" ON "list_invitations"("list_id");

-- AddForeignKey
ALTER TABLE "list_invitations" ADD CONSTRAINT "list_invitations_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "list_invitations" ADD CONSTRAINT "list_invitations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- At most one active invitation per list (replacement revokes the previous one atomically).
CREATE UNIQUE INDEX "list_invitations_one_active_per_list" ON "list_invitations"("list_id") WHERE "revoked_at" IS NULL;
