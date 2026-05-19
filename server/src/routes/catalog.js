import express from 'express';
import pool from '../db.js';

const router = express.Router();

function normalizeCatalogRow(row) {
  return {
    ...row,
    is_custom: Number(row.is_custom) === 1,
  };
}

router.get('/allergens', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, is_custom FROM allergens ORDER BY id ASC'
    );
    res.json({ data: rows.map(normalizeCatalogRow) });
  } catch (e) {
    next(e);
  }
});

router.get('/diet-preferences', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, is_custom FROM diet_preferences ORDER BY id ASC'
    );
    res.json({ data: rows.map(normalizeCatalogRow) });
  } catch (e) {
    next(e);
  }
});

router.get('/exercise-preferences', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, is_custom FROM exercise_preferences ORDER BY id ASC'
    );
    res.json({ data: rows.map(normalizeCatalogRow) });
  } catch (e) {
    next(e);
  }
});

export default router;
