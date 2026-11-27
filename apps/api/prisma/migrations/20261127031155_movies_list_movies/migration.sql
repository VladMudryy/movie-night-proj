-- CreateTable
CREATE TABLE "movies" (
    "id" UUID NOT NULL,
    "tmdb_id" INTEGER NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "overview" TEXT,
    "release_date" DATE,
    "release_year" INTEGER,
    "poster_path" VARCHAR(100),
    "vote_average" REAL,
    "vote_count" INTEGER NOT NULL DEFAULT 0,
    "genres" TEXT[],
    "metadata_updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "movies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "list_movies" (
    "list_id" UUID NOT NULL,
    "movie_id" UUID NOT NULL,
    "added_by_id" UUID,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "watched" BOOLEAN NOT NULL DEFAULT false,
    "watched_at" TIMESTAMPTZ(3),
    "watched_by_id" UUID,

    CONSTRAINT "list_movies_pkey" PRIMARY KEY ("list_id","movie_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "movies_tmdb_id_key" ON "movies"("tmdb_id");

-- CreateIndex
CREATE INDEX "list_movies_movie_id_idx" ON "list_movies"("movie_id");

-- AddForeignKey
ALTER TABLE "list_movies" ADD CONSTRAINT "list_movies_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "list_movies" ADD CONSTRAINT "list_movies_movie_id_fkey" FOREIGN KEY ("movie_id") REFERENCES "movies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "list_movies" ADD CONSTRAINT "list_movies_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "list_movies" ADD CONSTRAINT "list_movies_watched_by_id_fkey" FOREIGN KEY ("watched_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
