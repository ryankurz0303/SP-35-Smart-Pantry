-- 001_initial_schema.sql
-- Smart Pantry core tables. Requires MySQL 8.0.16+ (CHECK constraints are enforced).
-- Run against the smart_pantry database. Safe to re-run: every table uses IF NOT EXISTS.
-- Every user-owned row has user_id -> users.id ON DELETE CASCADE, so deleting a user removes their data.

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email          VARCHAR(255) NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,           -- salted scrypt hash (src/utils/password.js), never plain text
  display_name   VARCHAR(100) NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- pantry_items: what the user has at home
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pantry_items (
  id               INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  user_id          INT UNSIGNED  NOT NULL,
  name             VARCHAR(150)  NOT NULL,
  brand            VARCHAR(100)  NULL,
  category         VARCHAR(50)   NOT NULL DEFAULT 'Other',   -- Produce, Dairy, Meat, Grains, ...
  quantity         DECIMAL(10,2) NOT NULL DEFAULT 1,
  unit             VARCHAR(20)   NOT NULL DEFAULT 'pcs',      -- pcs, g, kg, ml, L, cup, tbsp, ...
  barcode          VARCHAR(32)   NULL,                        -- EAN/UPC from Open Food Facts lookups
  image_url        VARCHAR(500)  NULL,
  purchased_date   DATE          NULL,
  expiration_date  DATE          NULL,
  source           ENUM('manual','barcode') NOT NULL DEFAULT 'manual',
  notes            VARCHAR(255)  NULL,
  created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pantry_user_expiration (user_id, expiration_date),  -- "expiring soon" queries
  KEY idx_pantry_user_barcode (user_id, barcode),
  CONSTRAINT fk_pantry_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_pantry_quantity CHECK (quantity >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- recipes: cached Spoonacular recipes (owner_user_id NULL, shared) or user-created ones
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS recipes (
  id                INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  owner_user_id     INT UNSIGNED      NULL,
  spoonacular_id    INT UNSIGNED      NULL,
  title             VARCHAR(255)      NOT NULL,
  image_url         VARCHAR(500)      NULL,
  ready_in_minutes  SMALLINT UNSIGNED NULL,
  servings          TINYINT UNSIGNED  NULL,
  calories          SMALLINT UNSIGNED NULL,
  instructions      TEXT              NULL,
  source_url        VARCHAR(500)      NULL,
  created_at        DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_recipes_spoonacular (spoonacular_id),
  KEY idx_recipes_owner (owner_user_id),
  CONSTRAINT fk_recipes_owner FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS recipe_ingredients (
  id          INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  recipe_id   INT UNSIGNED      NOT NULL,
  name        VARCHAR(150)      NOT NULL,
  quantity    DECIMAL(10,2)     NULL,                -- NULL for "to taste"
  unit        VARCHAR(20)       NULL,
  sort_order  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_recipe_ingredients_recipe (recipe_id),
  CONSTRAINT fk_recipe_ingredients_recipe FOREIGN KEY (recipe_id) REFERENCES recipes (id) ON DELETE CASCADE,
  CONSTRAINT chk_recipe_ingredients_quantity CHECK (quantity IS NULL OR quantity >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- A user's favourited recipes
CREATE TABLE IF NOT EXISTS saved_recipes (
  user_id    INT UNSIGNED NOT NULL,
  recipe_id  INT UNSIGNED NOT NULL,
  saved_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, recipe_id),
  KEY idx_saved_recipes_recipe (recipe_id),
  CONSTRAINT fk_saved_recipes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_recipes_recipe FOREIGN KEY (recipe_id) REFERENCES recipes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- meal_plans: one row per planned meal slot
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS meal_plans (
  id          INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED     NOT NULL,
  plan_date   DATE             NOT NULL,
  meal_type   ENUM('breakfast','lunch','dinner','snack') NOT NULL,
  recipe_id   INT UNSIGNED     NULL,                 -- NULL for free-text meals like "Leftovers"
  title       VARCHAR(255)     NOT NULL,             -- kept even if the recipe is deleted
  servings    TINYINT UNSIGNED NOT NULL DEFAULT 1,
  notes       VARCHAR(255)     NULL,
  created_at  DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_meal_plans_user_date (user_id, plan_date),
  KEY idx_meal_plans_recipe (recipe_id),
  CONSTRAINT fk_meal_plans_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_meal_plans_recipe FOREIGN KEY (recipe_id) REFERENCES recipes (id) ON DELETE SET NULL,
  CONSTRAINT chk_meal_plans_servings CHECK (servings >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- grocery_items: shopping list, manual or generated from the meal plan
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grocery_items (
  id            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  user_id       INT UNSIGNED  NOT NULL,
  name          VARCHAR(150)  NOT NULL,
  quantity      DECIMAL(10,2) NOT NULL DEFAULT 1,
  unit          VARCHAR(20)   NOT NULL DEFAULT 'pcs',
  section       VARCHAR(50)   NOT NULL DEFAULT 'Other',   -- store aisle: Produce, Dairy, Pantry, ...
  is_checked    BOOLEAN       NOT NULL DEFAULT FALSE,
  source        ENUM('manual','meal_plan') NOT NULL DEFAULT 'manual',
  meal_plan_id  INT UNSIGNED  NULL,
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_grocery_user_checked (user_id, is_checked),
  KEY idx_grocery_meal_plan (meal_plan_id),
  CONSTRAINT fk_grocery_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_grocery_meal_plan FOREIGN KEY (meal_plan_id) REFERENCES meal_plans (id) ON DELETE SET NULL,
  CONSTRAINT chk_grocery_quantity CHECK (quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
