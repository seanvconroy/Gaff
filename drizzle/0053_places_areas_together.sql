-- Q69: every new server reads all the areas at once. Each deploy used to write every curated
-- place and landmark again, which left the areas spread over some 2,200 pages of the table.
-- This puts them side by side once (about 70 pages); the loader now keeps them so, by writing
-- the areas first and only a row that has changed (src/server/places/load.ts).
CLUSTER "places" USING "places_area_idx";
