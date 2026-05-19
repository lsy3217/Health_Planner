DROP TABLE IF EXISTS `plan_exercise_preferences`;
DROP TABLE IF EXISTS `plan_diet_preferences`;
DROP TABLE IF EXISTS `plan_allergens`;
DROP TABLE IF EXISTS `daily_plans`;
DROP TABLE IF EXISTS `plans`;
DROP TABLE IF EXISTS `exercise_preferences`;
DROP TABLE IF EXISTS `diet_preferences`;
DROP TABLE IF EXISTS `allergens`;

CREATE TABLE `allergens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `is_custom` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `diet_preferences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `is_custom` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `exercise_preferences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `is_custom` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `plans` (
  `id` int NOT NULL AUTO_INCREMENT,
  `current_weight` decimal(5,1) NOT NULL,
  `target_weight` decimal(5,1) NOT NULL,
  `target_days` int NOT NULL,
  `gender` enum('male','female') NOT NULL,
  `age` int unsigned NOT NULL DEFAULT '30',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `daily_plans` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plan_id` int NOT NULL,
  `day_index` tinyint NOT NULL,
  `meal_type` enum('breakfast','lunch','dinner','snack','exercise') NOT NULL,
  `description` varchar(255) NOT NULL,
  `calories` int NOT NULL DEFAULT '0',
  `generated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_meal` (`plan_id`,`day_index`,`meal_type`),
  CONSTRAINT `daily_plans_ibfk_1` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`) ON DELETE CASCADE,
  CONSTRAINT `daily_plans_chk_1` CHECK ((`day_index` between 1 and 7))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `plan_allergens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plan_id` int NOT NULL,
  `allergen_id` int DEFAULT NULL,
  `custom_value` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `plan_id` (`plan_id`),
  KEY `allergen_id` (`allergen_id`),
  CONSTRAINT `plan_allergens_ibfk_1` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`) ON DELETE CASCADE,
  CONSTRAINT `plan_allergens_ibfk_2` FOREIGN KEY (`allergen_id`) REFERENCES `allergens` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `plan_diet_preferences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plan_id` int NOT NULL,
  `preference_id` int DEFAULT NULL,
  `custom_value` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `plan_id` (`plan_id`),
  KEY `preference_id` (`preference_id`),
  CONSTRAINT `plan_diet_preferences_ibfk_1` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`) ON DELETE CASCADE,
  CONSTRAINT `plan_diet_preferences_ibfk_2` FOREIGN KEY (`preference_id`) REFERENCES `diet_preferences` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `plan_exercise_preferences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plan_id` int NOT NULL,
  `preference_id` int DEFAULT NULL,
  `custom_value` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `plan_id` (`plan_id`),
  KEY `preference_id` (`preference_id`),
  CONSTRAINT `plan_exercise_preferences_ibfk_1` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`) ON DELETE CASCADE,
  CONSTRAINT `plan_exercise_preferences_ibfk_2` FOREIGN KEY (`preference_id`) REFERENCES `exercise_preferences` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
