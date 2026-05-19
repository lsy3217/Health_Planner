-- 为 plans 表增加年龄字段（用于热量与方案微调）。在已有库上执行一次即可。
ALTER TABLE plans
  ADD COLUMN age INT UNSIGNED NOT NULL DEFAULT 30 COMMENT '用户年龄（岁）' AFTER gender;
