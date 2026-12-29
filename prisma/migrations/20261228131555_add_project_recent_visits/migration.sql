-- CreateTable
CREATE TABLE "project_recent_visits" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "last_visited_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_recent_visits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "project_recent_visits_user_id_last_visited_at_idx" ON "project_recent_visits"("user_id", "last_visited_at");

-- CreateIndex
CREATE UNIQUE INDEX "project_recent_visits_user_id_project_id_key" ON "project_recent_visits"("user_id", "project_id");

-- AddForeignKey
ALTER TABLE "project_recent_visits" ADD CONSTRAINT "project_recent_visits_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_recent_visits" ADD CONSTRAINT "project_recent_visits_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
