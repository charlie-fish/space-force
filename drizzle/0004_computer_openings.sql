CREATE TABLE IF NOT EXISTS sf_computer_openings (name TEXT PRIMARY KEY, starts INTEGER NOT NULL CHECK(starts >= 0));
