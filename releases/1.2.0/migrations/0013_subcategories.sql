-- Subcategories: a list of names under each category. Deleting a category deletes its subcategories.
CREATE TABLE subcategories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE (category_id, name)
);
CREATE INDEX idx_subcategories_user ON subcategories(user_id);
