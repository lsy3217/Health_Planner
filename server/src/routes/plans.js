import express from 'express';
import pool from '../db.js';
import { buildDailyRows, buildMealSlotRow, buildWeekRows } from '../services/planGenerator.js';

const router = express.Router();

function badRequest(res, message) {
  return res.status(400).json({ error: message });
}

/** 统一为可 JSON 序列化的数字/字符串，避免 BigInt / DECIMAL 字符串导致响应或前端合并异常 */
function serializeDailyRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    day_index: Number(row.day_index),
    meal_type: String(row.meal_type ?? '')
      .trim()
      .toLowerCase(),
    description: row.description,
    calories: Number(row.calories),
    generated_at: row.generated_at,
  };
}

function parseVariation(body) {
  if (body != null && typeof body === 'object' && Object.hasOwn(body, 'variation')) {
    const v = Number(body.variation);
    if (Number.isFinite(v)) return Math.floor(Math.abs(v % 2147483647));
  }
  return Math.floor(Date.now() % 2147483647);
}

function mergeCustomLabel(name, customValue) {
  if (!customValue) return name;
  return `${name ?? '未知'}(${customValue})`;
}

async function loadPlanContext(connection, planRow) {
  const planId = planRow.id;

  const [arows] = await connection.query(
    `SELECT pa.allergen_id AS id, pa.custom_value AS customValue, a.name
     FROM plan_allergens pa
     LEFT JOIN allergens a ON a.id = pa.allergen_id
     WHERE pa.plan_id = :planId`,
    { planId }
  );
  const [drows] = await connection.query(
    `SELECT pd.preference_id AS id, pd.custom_value AS customValue, d.name
     FROM plan_diet_preferences pd
     LEFT JOIN diet_preferences d ON d.id = pd.preference_id
     WHERE pd.plan_id = :planId`,
    { planId }
  );
  const [erows] = await connection.query(
    `SELECT pe.preference_id AS id, pe.custom_value AS customValue, e.name
     FROM plan_exercise_preferences pe
     LEFT JOIN exercise_preferences e ON e.id = pe.preference_id
     WHERE pe.plan_id = :planId`,
    { planId }
  );

  const allergenLabels = arows.map((r) => mergeCustomLabel(r.name ?? '未知', r.customValue));
  const dietLabels = drows.map((r) => mergeCustomLabel(r.name ?? '未知', r.customValue));
  const exerciseLabels = erows.map((r) => mergeCustomLabel(r.name ?? '未知', r.customValue));

  return {
    currentWeight: Number(planRow.current_weight),
    targetWeight: Number(planRow.target_weight),
    targetDays: Number(planRow.target_days),
    gender: planRow.gender,
    age: planRow.age != null ? Number(planRow.age) : 30,
    allergenLabels,
    dietLabels,
    exerciseLabels,
  };
}

/** POST /api/plans */
router.post('/', async (req, res, next) => {
  const {
    currentWeight,
    targetWeight,
    targetDays,
    gender,
    age,
    allergens = [],
    dietPreferences = [],
    exercisePreferences = [],
  } = req.body ?? {};

  if (
    currentWeight == null ||
    targetWeight == null ||
    targetDays == null ||
    !gender ||
    age == null
  ) {
    return badRequest(
      res,
      '缺少必填字段：currentWeight, targetWeight, targetDays, gender, age'
    );
  }
  if (!['male', 'female'].includes(gender)) {
    return badRequest(res, 'gender 必须是 male 或 female');
  }
  const cw = Number(currentWeight);
  const tw = Number(targetWeight);
  const td = Number(targetDays);
  const ageNum = Number(age);
  if (Number.isNaN(cw) || Number.isNaN(tw) || Number.isNaN(td) || td < 1 || cw <= 0 || tw <= 0) {
    return badRequest(res, '体重与天数需为有效正数');
  }
  if (Number.isNaN(ageNum) || ageNum < 14 || ageNum > 90) {
    return badRequest(res, '年龄需为 14–90 之间的整数');
  }
  if (tw >= cw) {
    return badRequest(res, '目标体重应小于当前体重');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rPlan] = await connection.execute(
      `INSERT INTO plans (current_weight, target_weight, target_days, gender, age)
       VALUES (:cw, :tw, :td, :gender, :age)`,
      { cw, tw, td, gender, age: Math.round(ageNum) }
    );
    const planId = rPlan.insertId;

    for (const item of allergens) {
      const id = item?.id;
      if (id == null) continue;
      await connection.execute(
        `INSERT INTO plan_allergens (plan_id, allergen_id, custom_value)
         VALUES (:planId, :allergenId, :customValue)`,
        {
          planId,
          allergenId: id,
          customValue: item.customValue?.trim() || null,
        }
      );
    }
    for (const item of dietPreferences) {
      const id = item?.id;
      if (id == null) continue;
      await connection.execute(
        `INSERT INTO plan_diet_preferences (plan_id, preference_id, custom_value)
         VALUES (:planId, :preferenceId, :customValue)`,
        {
          planId,
          preferenceId: id,
          customValue: item.customValue?.trim() || null,
        }
      );
    }
    for (const item of exercisePreferences) {
      const id = item?.id;
      if (id == null) continue;
      await connection.execute(
        `INSERT INTO plan_exercise_preferences (plan_id, preference_id, custom_value)
         VALUES (:planId, :preferenceId, :customValue)`,
        {
          planId,
          preferenceId: id,
          customValue: item.customValue?.trim() || null,
        }
      );
    }

    const [planRow] = await connection.query('SELECT * FROM plans WHERE id = :planId LIMIT 1', {
      planId,
    });
    const ctx = await loadPlanContext(connection, planRow[0]);
    const rows = buildWeekRows(ctx, 0);

    for (const row of rows) {
      await connection.execute(
        `INSERT INTO daily_plans (plan_id, day_index, meal_type, description, calories)
         VALUES (:planId, :dayIndex, :mealType, :description, :calories)`,
        {
          planId,
          dayIndex: row.day_index,
          mealType: row.meal_type,
          description: row.description,
          calories: row.calories,
        }
      );
    }

    await connection.commit();
    res.status(201).json({ id: planId, message: '计划已创建' });
  } catch (e) {
    await connection.rollback();
    next(e);
  } finally {
    connection.release();
  }
});

/** GET /api/plans/:id */
router.get('/:id', async (req, res, next) => {
  const planId = Number(req.params.id);
  if (Number.isNaN(planId)) return badRequest(res, '无效的计划 id');

  try {
    const [plans] = await pool.query('SELECT * FROM plans WHERE id = ? LIMIT 1', [planId]);
    if (!plans.length) return res.status(404).json({ error: '计划不存在' });

    const [daily] = await pool.query(
      `SELECT id, day_index, meal_type, description, calories, generated_at
       FROM daily_plans WHERE plan_id = ? ORDER BY day_index ASC, FIELD(meal_type, 'breakfast','lunch','dinner','snack','exercise')`,
      [planId]
    );

    const dailyPlans = daily.map(serializeDailyRow);

    const [allergens] = await pool.query(
      `SELECT pa.id, pa.allergen_id AS allergenId, a.name, pa.custom_value AS customValue
       FROM plan_allergens pa
       LEFT JOIN allergens a ON a.id = pa.allergen_id
       WHERE pa.plan_id = ?`,
      [planId]
    );
    const [diet] = await pool.query(
      `SELECT pd.id, pd.preference_id AS preferenceId, d.name, pd.custom_value AS customValue
       FROM plan_diet_preferences pd
       LEFT JOIN diet_preferences d ON d.id = pd.preference_id
       WHERE pd.plan_id = ?`,
      [planId]
    );
    const [exercise] = await pool.query(
      `SELECT pe.id, pe.preference_id AS preferenceId, e.name, pe.custom_value AS customValue
       FROM plan_exercise_preferences pe
       LEFT JOIN exercise_preferences e ON e.id = pe.preference_id
       WHERE pe.plan_id = ?`,
      [planId]
    );

    res.json({
      plan: plans[0],
      allergens,
      dietPreferences: diet,
      exercisePreferences: exercise,
      dailyPlans,
    });
  } catch (e) {
    next(e);
  }
});

const MEAL_REFRESH_TYPES = new Set(['breakfast', 'lunch', 'dinner', 'snack']);

/** POST /api/plans/:id/days/:dayIndex/meals/:mealType/refresh — 只更换某一餐食谱 */
router.post('/:id/days/:dayIndex/meals/:mealType/refresh', async (req, res, next) => {
  const planId = Number(req.params.id);
  const dayIndex = Number(req.params.dayIndex);
  const mealType = String(req.params.mealType || '').toLowerCase();
  const variation = parseVariation(req.body);

  if (Number.isNaN(planId) || Number.isNaN(dayIndex)) {
    return badRequest(res, '无效的参数');
  }
  if (dayIndex < 1 || dayIndex > 7) {
    return badRequest(res, 'dayIndex 必须在 1–7 之间');
  }
  if (!MEAL_REFRESH_TYPES.has(mealType)) {
    return badRequest(res, 'mealType 必须是 breakfast、lunch、dinner、snack 之一');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [plans] = await connection.query('SELECT * FROM plans WHERE id = :planId LIMIT 1', {
      planId,
    });
    if (!plans.length) {
      await connection.rollback();
      return res.status(404).json({ error: '计划不存在' });
    }

    const ctx = await loadPlanContext(connection, plans[0]);
    const row = buildMealSlotRow(ctx, dayIndex, mealType, variation);

    const [rUpdate] = await connection.execute(
      `UPDATE daily_plans
       SET description = :description, calories = :calories, generated_at = CURRENT_TIMESTAMP
       WHERE plan_id = :planId AND day_index = :dayIndex AND meal_type = :mealType`,
      {
        description: row.description,
        calories: row.calories,
        planId,
        dayIndex,
        mealType,
      }
    );

    if (rUpdate.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: '未找到该餐次记录' });
    }

    const [updated] = await connection.query(
      `SELECT id, day_index, meal_type, description, calories, generated_at
       FROM daily_plans
       WHERE plan_id = ? AND day_index = ? AND meal_type = ?
       LIMIT 1`,
      [planId, dayIndex, mealType]
    );

    await connection.commit();

    res.json({
      dayIndex,
      mealType,
      variation,
      dailyPlan: serializeDailyRow(updated[0]),
    });
  } catch (e) {
    await connection.rollback();
    next(e);
  } finally {
    connection.release();
  }
});

/** POST /api/plans/:id/regenerate-week — 按当前画像重新生成整周（7×5 条） */
router.post('/:id/regenerate-week', async (req, res, next) => {
  const planId = Number(req.params.id);
  const variation = parseVariation(req.body);

  if (Number.isNaN(planId)) {
    return badRequest(res, '无效的计划 id');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [plans] = await connection.query('SELECT * FROM plans WHERE id = :planId LIMIT 1', {
      planId,
    });
    if (!plans.length) {
      await connection.rollback();
      return res.status(404).json({ error: '计划不存在' });
    }

    const ctx = await loadPlanContext(connection, plans[0]);
    const newRows = buildWeekRows(ctx, variation);

    await connection.execute('DELETE FROM daily_plans WHERE plan_id = ?', [planId]);

    for (const row of newRows) {
      await connection.execute(
        `INSERT INTO daily_plans (plan_id, day_index, meal_type, description, calories)
         VALUES (:planId, :dayIndex, :mealType, :description, :calories)`,
        {
          planId,
          dayIndex: row.day_index,
          mealType: row.meal_type,
          description: row.description,
          calories: row.calories,
        }
      );
    }

    await connection.commit();

    const [daily] = await pool.query(
      `SELECT id, day_index, meal_type, description, calories, generated_at
       FROM daily_plans WHERE plan_id = ?
       ORDER BY day_index ASC, FIELD(meal_type, 'breakfast','lunch','dinner','snack','exercise')`,
      [planId]
    );

    res.json({ variation, dailyPlans: daily.map(serializeDailyRow) });
  } catch (e) {
    await connection.rollback();
    next(e);
  } finally {
    connection.release();
  }
});

/** POST /api/plans/:id/days/:dayIndex/regenerate */
router.post('/:id/days/:dayIndex/regenerate', async (req, res, next) => {
  const planId = Number(req.params.id);
  const dayIndex = Number(req.params.dayIndex);
  const variation = parseVariation(req.body);

  if (Number.isNaN(planId) || Number.isNaN(dayIndex)) {
    return badRequest(res, '无效的参数');
  }
  if (dayIndex < 1 || dayIndex > 7) {
    return badRequest(res, 'dayIndex 必须在 1–7 之间');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [plans] = await connection.query('SELECT * FROM plans WHERE id = :planId LIMIT 1', {
      planId,
    });
    if (!plans.length) {
      await connection.rollback();
      return res.status(404).json({ error: '计划不存在' });
    }

    const ctx = await loadPlanContext(connection, plans[0]);
    const newRows = buildDailyRows(ctx, dayIndex, variation);

    await connection.execute('DELETE FROM daily_plans WHERE plan_id = ? AND day_index = ?', [
      planId,
      dayIndex,
    ]);

    for (const row of newRows) {
      await connection.execute(
        `INSERT INTO daily_plans (plan_id, day_index, meal_type, description, calories)
         VALUES (:planId, :dayIndex, :mealType, :description, :calories)`,
        {
          planId,
          dayIndex: row.day_index,
          mealType: row.meal_type,
          description: row.description,
          calories: row.calories,
        }
      );
    }

    await connection.commit();

    const [daily] = await pool.query(
      `SELECT id, day_index, meal_type, description, calories, generated_at
       FROM daily_plans WHERE plan_id = ? AND day_index = ?
       ORDER BY FIELD(meal_type, 'breakfast','lunch','dinner','snack','exercise')`,
      [planId, dayIndex]
    );

    res.json({ dayIndex, variation, dailyPlans: daily.map(serializeDailyRow) });
  } catch (e) {
    await connection.rollback();
    next(e);
  } finally {
    connection.release();
  }
});

/** GET /api/plans/:id/export.csv */
router.get('/:id/export.csv', async (req, res, next) => {
  const planId = Number(req.params.id);
  if (Number.isNaN(planId)) return badRequest(res, '无效的计划 id');

  try {
    const [plans] = await pool.query('SELECT * FROM plans WHERE id = ? LIMIT 1', [planId]);
    if (!plans.length) return res.status(404).json({ error: '计划不存在' });

    const [daily] = await pool.query(
      `SELECT day_index, meal_type, description, calories
       FROM daily_plans WHERE plan_id = ?
       ORDER BY day_index ASC, FIELD(meal_type, 'breakfast','lunch','dinner','snack','exercise')`,
      [planId]
    );

    const mealLabel = {
      breakfast: '早餐',
      lunch: '午餐',
      dinner: '晚餐',
      snack: '加餐',
      exercise: '运动',
    };

    const escape = (s) =>
      `"${String(s).replace(/"/g, '""').replace(/\r\n|\r|\n/g, ' ')}"`;
    const lines = [
      '\ufeff星期,餐次/运动,内容,热量(kcal)',
      ...daily.map((r) =>
        [
          `第${r.day_index}天`,
          mealLabel[r.meal_type] ?? r.meal_type,
          escape(r.description),
          r.calories,
        ].join(',')
      ),
    ];

    const csv = lines.join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="health-plan-${planId}.csv"`);
    res.send(csv);
  } catch (e) {
    next(e);
  }
});

export default router;
