-- 003_meal_plan_grocery.sql
-- Meal planner: one meal per (user, day, meal type) so saving a slot is an upsert.
-- Remove any duplicate slots first (keeps the newest row).
DELETE m1 FROM meal_plans m1
  JOIN meal_plans m2
    ON m1.user_id = m2.user_id AND m1.plan_date = m2.plan_date AND m1.meal_type = m2.meal_type AND m1.id < m2.id;
ALTER TABLE meal_plans ADD UNIQUE KEY uq_meal_plans_slot (user_id, plan_date, meal_type);

-- Store aisle from Spoonacular ("Produce", "Milk, Eggs, Other Dairy") -> grocery section.
ALTER TABLE recipe_ingredients ADD COLUMN aisle VARCHAR(100) NULL AFTER unit;

-- Generated grocery suggestions whose units couldn't be compared with the pantry wait for the user to confirm them.
ALTER TABLE grocery_items
  ADD COLUMN needs_review BOOLEAN NOT NULL DEFAULT FALSE AFTER is_checked,
  ADD COLUMN note VARCHAR(255) NULL AFTER needs_review;
