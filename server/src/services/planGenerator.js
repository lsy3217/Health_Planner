/**
 * 根据用户画像生成一周吃练计划（描述与热量为启发式，非医疗建议）
 */

function estimateDailyCalories(currentWeight, targetWeight, targetDays, gender, ageYears) {
  const cw = Math.max(30, Number(currentWeight) || 70);
  const tw = Math.max(30, Number(targetWeight) || 65);
  const lossKg = Math.max(0, cw - tw);
  const days = Math.max(7, Math.min(400, Number(targetDays) || 30));

  let deficit = Math.round((lossKg * 7700) / days);
  // 上限略收紧，避免「减太多」把所有人都压到同一安全下限，导致年龄/周期差异被抹平
  deficit = Math.min(800, Math.max(180, deficit));

  const base = gender === 'female' ? 1540 : 1740;
  const weightAdj = Math.round((cw - 70) * 13);

  const age = Math.min(90, Math.max(14, Number(ageYears) || 30));
  const ageAdj = Math.round((30 - age) * 16);

  const paceFactor = Math.min(1.18, Math.max(0.86, 60 / days));

  const raw = (base + weightAdj + ageAdj) * paceFactor - deficit;
  // 下限略低，使不同画像不会大量撞同一数值；仍保留合理底线
  return Math.max(1080, Math.min(3000, Math.round(raw)));
}

function buildAvoidNote(allergenLabels) {
  if (!allergenLabels.length) return '';
  return `（避开：${allergenLabels.join('、')}）`;
}

/** 把年龄、周期、体重等压进模板种子，使画像不同则文案组合也不同 */
function profileJitter(ctx) {
  const a = Math.min(90, Math.max(14, Number(ctx.age) || 30));
  const td = Math.max(7, Math.min(400, Number(ctx.targetDays) || 30));
  const cw = Number(ctx.currentWeight) || 70;
  const tw = Number(ctx.targetWeight) || 65;
  const g = ctx.gender === 'female' ? 1 : 0;
  return Math.round(a * 29 + td * 41 + cw * 7 + tw * 13 + g * 149);
}

function pickExercise(exerciseLabels, dayIndex) {
  const noSport = exerciseLabels.some((s) => s.includes('不喜欢'));
  if (noSport) {
    return ['饭后散步20–30分钟', '拉伸5分钟', '日常活动尽量多走楼梯'][dayIndex % 3];
  }
  const pool = exerciseLabels.filter((s) => s !== '其他' && s !== '其它');
  const list = pool.length ? pool : ['低强度有氧'];
  const name = list[dayIndex % list.length];
  const templates = {
    瑜伽: '瑜伽跟练25–40分钟（核心+柔韧）',
    跑步: '慢跑或快走30–35分钟（心率中等）',
    力量训练: '全身力量训练35–45分钟（中等重量）',
    游泳: '游泳30–40分钟（中等强度）',
  };
  return templates[name] ?? `${name} 30分钟左右（量力而行）`;
}

function mealIdeas(prefs, avoidNote, mealType, calories, seed) {
  const light = prefs.some((p) => p.includes('清淡'));
  const heavy = prefs.some((p) => p.includes('重口味'));
  const sweet = prefs.some((p) => p.includes('甜食'));
  const fruit = prefs.some((p) => p.includes('水果'));

  const style = heavy && !light ? '可用少量辣椒/香料提味，少油' : '少油少盐';
  const sweetNote = sweet ? '；可加少量低糖酸奶/水果作点缀' : '';
  const fruitNote = fruit ? '；配一份当季水果' : '';

  const n = Math.abs(seed) % 1000;

  const breakfastVariants = light
    ? [
        `燕麦粥+水煮蛋+焯水西兰花 ${style}${fruitNote}${avoidNote}`,
        `杂粮粥+茶叶蛋+凉拌黄瓜 ${style}${avoidNote}`,
        `希腊酸奶碗（燕麦碎+浆果）+水煮蛋 ${style}${avoidNote}`,
        `蒸南瓜+鸡胸肉条+生菜 ${style}${fruitNote}${avoidNote}`,
      ]
    : [
        `全麦三明治（蛋/鸡胸）+牛奶或豆浆 ${style}${sweetNote}${avoidNote}`,
        `菜肉馄饨8–10个+烫青菜 ${style}${avoidNote}`,
        `红薯+煎蛋+豆浆 ${style}${sweetNote}${avoidNote}`,
        `杂粮煎饼（少酱）+无糖豆浆 ${style}${avoidNote}`,
      ];

  const lunchVariants = [
    `杂粮饭半碗+清炒时蔬+瘦肉/鱼/豆腐 ${style}${avoidNote}`,
    `荞麦面+番茄鸡蛋卤+焯菠菜 ${style}${avoidNote}`,
    `藜麦饭+蒜蓉西兰花+清蒸鸡腿 ${style}${avoidNote}`,
    `二米饭+菌菇炒肉片+凉拌海带 ${style}${avoidNote}`,
    `沙拉碗（鸡胸/豆腐+粗粮+蔬菜） ${style}${avoidNote}`,
    `番茄牛肉+少量意面+生菜 ${style}${avoidNote}`,
  ];

  const dinnerVariants = [
    `蔬菜汤+蒸薯类+白肉/豆制品 ${style}${avoidNote}`,
    `冬瓜丸子汤（瘦）+凉拌木耳+半根玉米 ${style}${avoidNote}`,
    `清蒸鱼/鸡胸+焯青菜+少量糙米 ${style}${avoidNote}`,
    `豆腐菌菇煲+凉拌黄瓜+小紫薯 ${style}${avoidNote}`,
    `番茄豆腐煲+焯芦笋+蒸山药 ${style}${avoidNote}`,
    `白灼虾/鸡胸+大拌菜+小米粥（小碗） ${style}${avoidNote}`,
  ];

  const snackVariants = fruit
    ? [
        `希腊酸奶一小杯+苹果或莓果${avoidNote}`,
        `无糖酸奶+一小把坚果${avoidNote}`,
        `黄瓜番茄条+少量鹰嘴豆泥${avoidNote}`,
        `柚子或橙子半个+无糖茶${avoidNote}`,
      ]
    : [
        `无糖酸奶或黄瓜番茄${avoidNote}`,
        `水煮蛋1个+黑咖啡/无糖茶${avoidNote}`,
        `小把杏仁或核桃${avoidNote}`,
        `海苔2小包+温水${avoidNote}`,
      ];

  const pick = (arr) => arr[n % arr.length];

  const map = {
    breakfast: pick(breakfastVariants),
    lunch: pick(lunchVariants),
    dinner: pick(dinnerVariants),
    snack: pick(snackVariants),
  };

  const text = map[mealType] ?? pick(lunchVariants);
  return `${text} · 约 ${calories} kcal`;
}

/** 粗略估算单次训练消耗（与画像、当日摄入相关，非精准测功） */
function estimateExerciseBurn(exerciseText, seed, ctx, dailyTotal) {
  const s = String(exerciseText || '');
  let base = 260;
  if (s.includes('散步')) base = 120;
  if (s.includes('拉伸')) base = 55;
  if (s.includes('瑜伽')) base = 140;
  if (s.includes('跑步') || s.includes('慢跑') || s.includes('快走')) base = 300;
  if (s.includes('游泳')) base = 380;
  if (s.includes('力量')) base = 240;
  base += (Math.abs(seed) % 6) * 22;

  const days = Math.max(7, Math.min(400, Number(ctx.targetDays) || 30));
  const pace = Math.min(1.14, Math.max(0.86, 52 / days));

  const age = Math.min(90, Math.max(14, Number(ctx.age) || 30));
  const ageScale = 1 + (30 - age) * 0.004;

  const genderBias = ctx.gender === 'female' ? 0.96 : 1.04;
  const combined = base * pace * ageScale * genderBias + dailyTotal * 0.034;
  return Math.min(620, Math.max(40, Math.round(combined)));
}

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];

/**
 * 仅重新生成某一天的一餐（热量仍按当日拆分，与整周生成规则一致）
 * @param {'breakfast'|'lunch'|'dinner'|'snack'} mealType
 */
export function buildMealSlotRow(ctx, dayIndex, mealType, variation = 0) {
  if (!MEAL_TYPES.includes(mealType)) {
    throw new Error(`mealType 必须是 ${MEAL_TYPES.join('、')} 之一`);
  }
  const dailyTotal = estimateDailyCalories(
    ctx.currentWeight,
    ctx.targetWeight,
    ctx.targetDays,
    ctx.gender,
    ctx.age
  );

  const b = Math.round(dailyTotal * 0.26);
  const l = Math.round(dailyTotal * 0.36);
  const d = Math.round(dailyTotal * 0.3);
  const s = Math.max(80, dailyTotal - b - l - d);
  const caloriesByType = { breakfast: b, lunch: l, dinner: d, snack: s };
  const calories = caloriesByType[mealType];

  const avoidNote = buildAvoidNote(ctx.allergenLabels);
  const pj = profileJitter(ctx);
  const seed = dayIndex * 13 + variation * 97 + pj;
  const seedOffset = { breakfast: 0, lunch: 1, dinner: 2, snack: 3 }[mealType];
  const description = mealIdeas(ctx.dietLabels, avoidNote, mealType, calories, seed + seedOffset);

  return {
    day_index: dayIndex,
    meal_type: mealType,
    description,
    calories,
  };
}

/**
 * @param {object} ctx
 * @param {number} [ctx.variation] 由 dayIndex、variation 推导，用于同日复刷时换花样
 */
export function buildDailyRows(ctx, dayIndex, variation = 0) {
  const dailyTotal = estimateDailyCalories(
    ctx.currentWeight,
    ctx.targetWeight,
    ctx.targetDays,
    ctx.gender,
    ctx.age
  );

  const b = Math.round(dailyTotal * 0.26);
  const l = Math.round(dailyTotal * 0.36);
  const d = Math.round(dailyTotal * 0.3);
  const s = Math.max(80, dailyTotal - b - l - d);

  const avoidNote = buildAvoidNote(ctx.allergenLabels);
  const pj = profileJitter(ctx);
  const seed = dayIndex * 13 + variation * 97 + pj;

  const exerciseText = pickExercise(ctx.exerciseLabels, dayIndex + variation);
  const exerciseSeed = dayIndex * 19 + variation * 23 + pj;
  const exerciseBurn = estimateExerciseBurn(exerciseText, exerciseSeed, ctx, dailyTotal);

  return [
    {
      day_index: dayIndex,
      meal_type: 'breakfast',
      description: mealIdeas(ctx.dietLabels, avoidNote, 'breakfast', b, seed),
      calories: b,
    },
    {
      day_index: dayIndex,
      meal_type: 'lunch',
      description: mealIdeas(ctx.dietLabels, avoidNote, 'lunch', l, seed + 1),
      calories: l,
    },
    {
      day_index: dayIndex,
      meal_type: 'dinner',
      description: mealIdeas(ctx.dietLabels, avoidNote, 'dinner', d, seed + 2),
      calories: d,
    },
    {
      day_index: dayIndex,
      meal_type: 'snack',
      description: mealIdeas(ctx.dietLabels, avoidNote, 'snack', s, seed + 3),
      calories: s,
    },
    {
      day_index: dayIndex,
      meal_type: 'exercise',
      description: `${exerciseText}${avoidNote ? '；训练前后注意补水' : ''}`,
      calories: exerciseBurn,
    },
  ];
}

export function buildWeekRows(ctx, variationOffset = 0) {
  const rows = [];
  for (let day = 1; day <= 7; day += 1) {
    rows.push(...buildDailyRows(ctx, day, variationOffset + day));
  }
  return rows;
}
